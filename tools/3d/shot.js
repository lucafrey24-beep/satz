const {chromium}=require('playwright'); const http=require('http'),fs=require('fs'),path=require('path');
const root='/tmp/b3d'; const srv=http.createServer((q,s)=>{const p=path.join(root,q.url.split('?')[0]); s.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.html')?'text/html':p.endsWith('.jpg')?'image/jpeg':'application/json'); fs.createReadStream(p).on('error',()=>{s.statusCode=404;s.end()}).pipe(s);}).listen(8765, async()=>{
 const b=await chromium.launch({args:['--use-gl=swiftshader','--enable-webgl','--ignore-gpu-blocklist']}); const pg=await b.newPage({viewport:{width:1800,height:600},deviceScaleFactor:2});
 pg.on('console',m=>console.log(m.text())); pg.on('pageerror',e=>console.log('ERR',e.message));
 await pg.goto('http://localhost:8765/view.html'+(process.argv[3]||'')); await pg.waitForFunction(()=>window.done,null,{timeout:60000});
 await pg.screenshot({path:process.argv[2]}); await b.close(); srv.close();});
