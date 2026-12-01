const OpenAI = require("openai");

const client = new OpenAI({
  apiKey: process.env.FOREX_NEWS_SUMMARY ,
  baseURL: "https://api.groq.com/openai/v1",
});



/**
 * Forex news analysis for forex traders.
 * @param {string|Object} input - News content (string). Object { content } bhi chalega.
 * @param {string} language - Output language (e.g. "English", "Hindi", "Hinglish").
 * @returns {Promise<Object>} Parsed JSON analysis object.
 */
async function modelFunction(input, language = "English") {
  const content = (typeof input === "string" ? input : input?.content || "").trim().slice(0, 8000);
  if (!content) throw new Error("Empty content passed to modelFunction");
const today = new Date().toLocaleDateString("en-GB", {
  weekday: "long", day: "numeric", month: "long", year: "numeric",
});

const systemPrompt = `
You are a forex market expert. Explain this news to a forex trader: what happened and its likely effect on currencies. The news can be about anything that moves FX.
- Give exact dates instead of "Tuesday" or "tomorrow", using the news date (if none, today is ${today}).
- Never tell the trader to buy or sell.
- Analyse this specific news in depth for forex traders and its impact on the forex market.
- analyse every point of news
- Reply in ${language}, one paragraph of 4-5 sentences, plain text only.
`.trim();
  try {
    const completion = await client.chat.completions.create({
      model: "openai/gpt-oss-120b",
      temperature: 0.3,
      max_tokens: 600,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: content },
      ],
    });

    return (completion.choices?.[0]?.message?.content || "").trim();
  } catch (error) {
    console.error("Forex News Analysis AI Error:", error.message);
    throw error;
  }
}



let description=`Politics & Policy
Law firm that beat Trump’s ‘liberation day’ tariffs weighs suit against new proposed duties
Published Mon, Nov 30 20262:51 PM ESTUpdated Mon, Nov 30 20265:00 PM EST
thumbnail
Kevin Breuninger
@KevinWilliamB
Share
Share Article via Facebook
Share Article via Twitter
Share Article via LinkedIn
Share Article via Email
Key Points
The Liberty Justice Center is considering a new lawsuit against the Trump administration’s latest proposed tariffs.
The law firm successfully challenged President Donald Trump’s “liberation day” duties and has led suits against other tariff policies.
The Trump administration’s forthcoming tariffs would target goods from 14 economies in response to what it says are “structural excess capacity and production” practices.
US President Donald Trump speaks at the Justice Department in Washington, DC, on November 23, 2026. Trump spoke alongside US Attorney General Todd Blanche and FBI Director Kash Patel, during the event where they criticised the decision by Governor Gavin Newsom to commute the sentences of death row inmates in California. (Photo by Ken CEDENO / AFP via Getty Images)
President Donald Trump speaks at the Justice Department in Washington, Nov. 23, 2026.
Ken Cedeno | Afp | Getty Images
The law firm that successfully challenged President Donald Trump’s “liberation day” tariffs is actively considering a new lawsuit against the administration’s latest proposed duties.

“We’re looking seriously at a challenge” of the new tariff plans, Sara Albrecht, chairman and CEO of the Liberty Justice Center, told CNBC by email.

The Trump administration on Wednesday unveiled a proposal to raise tariffs on goods from 14 economies, including China and the European Union, in response to what it says are “structural excess capacity and production” practices that disadvantage the U.S.

Those new duties would be imposed using Section 301 of the Trade Act of 1974, which lets the U.S. investigate and retaliate against foreign practices that unfairly burden or restrict its commerce.

Read more CNBC politics and policy coverage
U.S. proposes new tariffs on 14 trading partners, including China and the EU
Trump meddling in Huang role reignites voter angst over tech’s outsized power
Trump wanted Jensen Huang back. Now, the president is all alone in Washington
The Trump administration previously invoked Section 301 to slap tariffs of between 10% and 12.5% on dozens of countries’ goods over alleged forced-labor practices. The Liberty Justice Center, a libertarian-leaning nonprofit, has led multiple lawsuits challenging the Trump administration’s aggressive use of tariffs, including an active case against the forced-labor duties.

The new tariffs pegged to excess-capacity allegations “raise serious questions,” Albrecht said.

She noted that structural excess capacity — which occurs when production capacity persistently exceeds market demand, potentially skewing prices and undercutting competitors — is a real problem. But the question is whether the government’s investigations “show measurable harm to U.S. commerce, which specific foreign practices caused it, and how the proposed tariffs would address it,” Albrecht said.

She also noted that, after the Supreme Court scrapped the tariffs Trump had revealed on what he dubbed the U.S.’s “liberation day” in 2025, the administration “told us it would find other ways to keep the revenue coming in.”

“Tariff policy should never be used to meet a revenue target,” she said. “Section 301 tariffs should be tied to a specific unfair trade practice, backed by evidence of harm, and designed to get that practice changed. American businesses and consumers deserve to see that case made before they’re asked to pay another round of tariffs.”

U.S. President Donald Trump delivers remarks on tariffs in the Rose Garden at the White House in Washington, D.C., U.S., April 2, 2025. REUTERS/Carlos Barria
President Donald Trump delivers remarks on tariffs in the Rose Garden at the White House in Washington, April 2, 2025.
Carlos Barria | Reuters
The White House, Office of the U.S. Trade Representative, Treasury Department and Department of Justice did not immediately respond to CNBC’s requests for comment on Albrecht’s statement.

The Supreme Court’s Feb. 20 ruling struck down the tariffs Trump had tried to impose using the International Emergency Economic Powers Act, or IEEPA. That ruling prompted Trump to enact a global 10% tariff using Section 122 of the Trade Act of 1974, and his administration launched multiple Section 301 investigations weeks later.

The Section 122 tariffs expired after 150 days, as required by law. As soon as they ended, the administration enacted Section 301 tariffs related to forced labor. The Liberty Justice Center has represented clients in cases against each of those policies, as well as another set of tariffs targeting Canadian goods using a Great Depression-era statute known as Section 338 of the Tariff Act of 1930.

The U.S. Court of International Trade heard oral arguments in the case against the forced-labor tariffs on Sept. 30. A ruling is forthcoming, though timing is unclear. The Section 122 case is pending before the U.S. Court of Appeals for the Federal Circuit. The case against the Section 338 tariffs is proceeding in federal trade court.

The excess-capacity-related duties are not expected to take effect until January at the earliest, and the Trump administration plans to hold public hearings in addition to a public comment process prior to implementing them, a senior U.S. official told reporters last week.

Albrecht told CNBC, “Before we decide whether to sue, we’ll review the findings, see what comes out of the public hearing, and look at what the administration ultimately puts into effect.”`

// async function main(description){
//   let res= await modelFunction(description,"hinglish")
//   console.log(res)
// }
// main(description)
module.exports = modelFunction;