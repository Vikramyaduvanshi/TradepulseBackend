let dotenv= require("dotenv")
const http = require("http")
let cookieParser= require("cookie-parser")
dotenv.config()
let express= require("express");
let {Server}=require("socket.io")
let cors=require("cors")
const newsrouter = require("./Route/routes");
let App= express();
const server = http.createServer(App)
App.use(express.json());

let PORT= process.env.PORT || 8000
App.use(cors({

    origin: "http://localhost:5173", 
    credentials: true

}))

// COOKIE PARSER
App.use(cookieParser())

const ConnectDb = require("./config");
// App.use(cors())
const axios = require("axios");
const cron = require("node-cron");
const { News } = require("./modal/modal");
// const generateSummary = require("./Route/generate_summary");
// const detectAssets = require("./Route/assest");
// const getPrice = require("./Route/assetsPrice");

const runDomesticPipeline = require("./Indian_Market/DomesticPipeLine");
const Indiarouter = require("./Indian_Market/Routes/first");
const Userrouter = require("./Userroutes/AuthRoutes");
const errorMiddleware = require("./middleware/errorMiddleware");
const setupSocket = require("./socket/socket");
const fULL_forex_analyse = require("./forex_market/Full_forex_analyse");
const CalenderHandleWithUpsert = require("./forex_market/Forex_Calender");
const convertToCron = require("./forex_market/convertToCron");
const { fetchAllNews } = require("./forex_market/forex_fetch");
const Forexrouter = require("./forex_market/routes");
const IndiaResultrouter = require("./Indian_Market/Routes/Resultapi");
const formatNews = require("./forex_market/formateforex");
const { finhubMAIN } = require("./forex_market/Finhub");
// const { generateSummary } = require("./  Route/generate_summary");

const io = new Server(server, {
  cors: {
    origin: "http://localhost:5173", 
    methods: ["GET", "POST"],
    credentials: true // Yeh allow karta hai cookies ko cross-origin bhejna
  }
});
// setup socket
// setupSocket(io)
setupSocket(io)

App.get("/test", (req, res)=>{

res.json({success:true, message:"testing routing is running successfully"});

})


App.use("/news", newsrouter);
App.use("/India", Indiarouter)
App.use("/user",Userrouter)
App.use("/forex", Forexrouter)
App.use("/india_result", IndiaResultrouter)




// ===============================
// ⏱️ CRON JOB
// ===============================
let flage=1
cron.schedule("*/30 * * * *", async () => {
 

 let assets = new Set();

 let rawNews = []
if(flage){
 rawNews= await fetchAllNews();
console.log("Running cron gnews :", new Date().toLocaleTimeString());
 flage=0
}else{
  rawNews=await finhubMAIN()
   console.log("Running cron finhub :", new Date().toLocaleTimeString());
  flage=1
}
 
  const formatted = await formatNews(rawNews);

  const map = new Map();

  // 🔥 STEP 4: Remove duplicates
  for (let news of formatted) {
    map.set(news.url, news);
  }

  const uniqueNews = Array.from(map.values());

  // 🔥 STEP 5: Save to DB
  for (let news of uniqueNews) {
    try {
      await News.updateOne(
        { url: news.url },
        { $setOnInsert: news },
        { upsert: true }
      );
    } catch (err) {
      console.log("Skip duplicate");
    }
  }

  // console.log("DB Updated", uniqueNews.length);
});


//crone for domestic
cron.schedule("*/30 * * * *", async () => {
  // console.log("⏰ domestic crone");

  try {
    await runDomesticPipeline();
  } catch (err) {
    console.log("Cron Error:", err.message);
  }
});


let eventJob = null;
let next_shedule = {};

function scheduleNextJob() {
  if (!next_shedule.time) return;

  // Purani cron band karega and next upcoming data ke bad run hoga
  if (eventJob) {
    eventJob.stop();
    eventJob.destroy?.();
  }

  eventJob = cron.schedule(next_shedule.time, async () => {
    // console.log("⏰ Dynamic Event Triggered");
    try {
      let res = await CalenderHandleWithUpsert();

      next_shedule.idx++;

      // res[idx] undefined ho to .time par crash hota tha, isliye check lagaya
      while (res[next_shedule.idx] && res[next_shedule.idx].time == "") {
        next_shedule.idx++;
      }

      if (res[next_shedule.idx]) {
        next_shedule.time = convertToCron(res[next_shedule.idx].time);

        // console.log("Next Event:", next_shedule.time);

        // next cron create
        scheduleNextJob();
      }
    } catch (e) {
      console.log("Dynamic Cron Error:", e.message);
    }
  });
}

cron.schedule("0 0 * * *", async () => {
  try {
    // console.log("⏰ Daily Calendar Refresh");
    // isme mene daily caleneder set krna and new cron update ka logic likhna hai
    let res = await CalenderHandleWithUpsert();

    // empty ho to res[0].time par crash hota tha, isliye pehle check
    if (!res || !res.length) return;

    let i = 0;
    while (res[i] && res[i].time == "") {
      i++;
    }

    // saare events ka time khaali ho to aage mat badho
    if (!res[i]) return;

    next_shedule.idx = i;
    next_shedule.time = convertToCron(res[i].time);

    // console.log("First Event:", next_shedule.time);

    scheduleNextJob();
  } catch (e) {
    console.log(e.message);
  }
});

cron.schedule("0 */2 * * *", async () => {
  // console.log("⏰ Cron running every 2 hour...");

  try {
    await fULL_forex_analyse();
  } catch (err) {
    console.log("Cron Error:", err.message);
  }
});





App.use(errorMiddleware)





server.listen(PORT, "0.0.0.0", () => {
    ConnectDb();
    console.log(`Server running on port ${PORT}`);
});