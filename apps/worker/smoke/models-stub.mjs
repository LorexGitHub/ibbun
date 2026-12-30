import { createServer } from "node:http";

const story = {
  title: "はじめての駅",
  text: "今日、私は駅へ行きます。駅で友だちを待ちます。友だちは大きいかばんを持っています。二人で電車に乗ります。町でパンを買います。それから、公園でパンを食べます。空はとても青いです。鳥もたくさんいます。夕方、二人は家に帰ります。",
};

createServer(async (req, res) => {
  const { model } = JSON.parse(Buffer.concat(await req.toArray()).toString());
  console.log(`model stub: ${model}`);
  const content = JSON.stringify(model.includes("kimi") ? story : { problems: [] });
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ model, message: { content }, done_reason: "stop", prompt_eval_count: 100, eval_count: 100 }));
}).listen(9759);
