// electron tools/shot.js out.png "tools/ref.html?eye=1" [w h]
const {app,BrowserWindow}=require('electron');const path=require('path'),fs=require('fs');
const a=process.argv.slice(2).filter(x=>!x.startsWith('--')&&!x.endsWith('shot.js'));
app.setPath('userData',path.join(require('os').tmpdir(),'eiliq-shot-'+process.pid));app.commandLine.appendSwitch('allow-file-access-from-files');app.commandLine.appendSwitch('force-device-scale-factor','1');
app.whenReady().then(async()=>{for(let i=0;i<a.length;i+=2){const w=new BrowserWindow({width:966,height:966,useContentSize:true,show:false,webPreferences:{offscreen:true}});
w.webContents.on('console-message',e=>console.log(e.message));const [f,q]=a[i+1].split('?');await w.loadFile(path.resolve(f),{search:q||''});
await new Promise(r=>setTimeout(r,1200));const d=await w.webContents.executeJavaScript('window.PNG||""');fs.writeFileSync(a[i],d?Buffer.from(d.split(',')[1],'base64'):(await w.webContents.capturePage()).toPNG());w.destroy()}app.exit()});
app.on('window-all-closed',()=>{});
