const { Calender, Finalanalysedforex } = require("../modal/modal");
const ForexTechnicalData = require("./forex_technical");
const forexMarketAnalysis = require("./ForexAianalyses");
const { gnewsdatafromdb } = require("./forex_fetch");
// Fetchcomineddata aur Cleangnewsdata abhi use nahi ho rahe, isliye hata diye

let pairs = [
  // Major Pairs
  "eurusd", "gbpusd", "usdjpy", "usdchf",
  "audusd", "nzdusd", "usdcad", "usdinr",

  // EUR Crosses
  "euraud", "eurgbp", "eurjpy", "eurnzd",

  // GBP Crosses
  "gbpaud", "gbpjpy", "gbpnzd",

  // AUD/NZD Crosses
  "audjpy", "audcad", "audnzd", "nzdjpy",

  // Metals
  "gold", "silver",
];

async function fetchcalenderdata() {
  const targetDates = [];
  const now = new Date();

  // Aaj ka din milakar agle 3 din (Total 4 days: 0, 1, 2, 3)
  for (let i = 0; i < 4; i++) {
    const nextDate = new Date(now);
    nextDate.setDate(now.getDate() + i);

    // Same wahi format jo database me store hai (e.g., "Tue Jun 23")
    const formattedDate = nextDate
      .toDateString()
      .split(" ")
      .slice(0, 3)
      .map((item, index) => (index === 2 ? String(Number(item)) : item))
      .join(" ");

    targetDates.push(formattedDate);
  }

  // MongoDB me $in operator se saari dates ka data ek sath
  let ds = await Calender.aggregate([
    { $match: { date: { $in: targetDates } } },
    { $sort: { updatedAt: 1 } },
  ]);

  return ds;
}

let isRunning = false; // pichla run khatam hone se pehle naya run na shuru ho

async function fULL_forex_analyse() {
  if (isRunning) return;
  isRunning = true;

  try {
    // Har run me naya array (pehle global tha, har run me data jud ke badhta jaata tha)
    const pairstechincaldata = [];

    for (let v of pairs) {
      try {
        let techinaldata = await ForexTechnicalData(v);
        pairstechincaldata.push(techinaldata);
      } catch (e) {
        console.log("Technical data error:", v, e.message); // ek pair fail ho to baaki chalein
      }
    }

    let next3dayscalender = await fetchcalenderdata();
    let gnews = await gnewsdatafromdb();
    let technical = pairstechincaldata;

    // yha pr ai ko data dunga ye and final har pair ke liye and full market analyse krke db me store karenege
    let previousanalysed = await Finalanalysedforex.findOne();

    const prompt = `
CURRENT TECHNICAL DATA

${JSON.stringify(technical)}

Next 3 days ECONOMIC CALENDAR

${JSON.stringify(next3dayscalender)}

GLOBAL FOREX NEWS

${JSON.stringify(gnews)}

PREVIOUS MARKET ANALYSIS
${JSON.stringify(previousanalysed)}


Analyze complete forex market and return JSON.
`;

    const aiAnalysis = await forexMarketAnalysis(prompt);
    console.log(aiAnalysis);

    // const updated = await Finalanalysedforex.findOneAndUpdate(
    //   {},
    //   { analyseddata: aiAnalysis },
    //   { new: true, upsert: true }
    // );
  } finally {
    isRunning = false;
  }
}

module.exports = fULL_forex_analyse;