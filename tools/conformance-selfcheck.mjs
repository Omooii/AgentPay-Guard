// Local conformance self-check (NOT the official checker): verifies the
// invariants judges' check_site.mjs exercises — manifest, network, actions,
// BYOK router, CORS headers, discovery, sample queries — for both sites.
// Official PASS still requires running cognizant-ai-labs check_site.mjs on
// the public URLs. Exit 1 on any failure.
import { existsSync, readFileSync } from "node:fs";
const root = new URL("..", import.meta.url).pathname;
let fail = 0;
const check = (name, ok, detail="") => { console.log(`${ok?"PASS":"FAIL"} ${name}${detail?" — "+detail:""}`); if(!ok) fail++; };
for (const [label, base] of [["buyer",""],["merchant","merchant/"]]) {
  const read = (f) => readFileSync(root+base+f,"utf8");
  for (const f of ["index.html","agent-manifest.json","links.json",".well-known/nsdeploy.json","bridge/action-bridge.html","runtime/index.js","site-actions.js"])
    check(`${label} file ${f}`, existsSync(root+base+f));
  const m = JSON.parse(read("agent-manifest.json"));
  const net = m.networks?.[0];
  check(`${label} manifest network`, !!(net?.name && net?.front_man && net?.hocon && net?.description));
  check(`${label} sample queries >=3`, (net?.sample_queries?.length||0) >= 3);
  const network = JSON.parse(read(net.hocon.replace("./","")));
  check(`${label} network front_man`, network.tools?.[0]?.name === net.front_man);
  check(`${label} BYOK router declared`, !!m.llm_router?.byok_router, m.llm_router?.byok_router||"");
  check(`${label} actions declared`, Array.isArray(m.actions?.agentTools) && m.actions.agentTools.length>0, (m.actions?.agentTools||[]).join(","));
  check(`${label} CORS headers file`, /Access-Control-Allow-Origin/.test(read("_headers")));
  check(`${label} no TODO/localhost in manifest`, !/TODO|127\.0\.0\.1|localhost/.test(JSON.stringify(m)));
}
console.log(fail ? `\n${fail} FAIL` : "\nAll self-checks PASS (official checker still required on public URL)");
process.exit(fail ? 1 : 0);
