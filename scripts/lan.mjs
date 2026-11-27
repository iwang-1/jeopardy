import { networkInterfaces } from 'node:os';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
const port=Number(process.env.PORT||4173);
if(!Number.isInteger(port)||port<1024||port>65535)throw new Error('PORT must be an integer from 1024 to 65535.');
function run(command,args){const r=spawnSync(command,args,{stdio:'inherit',env:{...process.env,CI:'true'}});if(r.status!==0)process.exit(r.status||1);}
// Check before building: a rebuild under a running server leaves it unable to serve its own styling.
// shortcut: only checks this port, so a second copy on another PORT from this folder still rebuilds; add a lock file if that is ever needed.
const free=await new Promise((done,fail)=>{const probe=createServer().once('error',e=>e.code==='EADDRINUSE'?done(false):fail(e)).listen(port,'0.0.0.0',()=>probe.close(()=>done(true)));});
if(!free){console.error(`\nPort ${port} is already in use, so your game server is probably already running. Nothing was rebuilt.\nTo keep playing, leave it running. To restart it, press Ctrl+C in its terminal, then run npm run lan again.\n`);process.exit(1);}
run(process.platform==='win32'?'npm.cmd':'npm',['run','build']);
const configPath=resolve('dist/server/wrangler.json');
const config=JSON.parse(readFileSync(configPath,'utf8'));
for(const db of config.d1_databases||[])db.migrations_dir=resolve('drizzle');
writeFileSync(configPath,JSON.stringify(config,null,2));
const wrangler=['--import','./scripts/sites-env.mjs','./node_modules/wrangler/bin/wrangler.js'];
run(process.execPath,[...wrangler,'d1','migrations','apply','DB','--local','--config',configPath,'--persist-to','.wrangler/lan-state']);
console.log('\nJEOPARDY — SAME-WI-FI PLAY\n');
for(const [name,addresses] of Object.entries(networkInterfaces()))for(const address of addresses||[])if(address.family==='IPv4'&&!address.internal)console.log(`Open on your laptop: http://${address.address}:${port} (${name})`);
console.log('\nUse your Wi-Fi address above, not localhost, so room QR codes work on phones.\nKeep this terminal open and your laptop awake. Press Ctrl+C to stop.\n');
const child=spawn(process.execPath,[...wrangler,'dev','--config',configPath,'--local','--persist-to','.wrangler/lan-state','--ip','0.0.0.0','--inspector-port','0','--port',String(port)],{stdio:'inherit'});
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>child.kill(signal));
child.on('exit',code=>process.exit(code||0));
