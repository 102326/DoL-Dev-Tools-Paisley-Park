'use strict';
// Preload only in a test CLI. The APK, user and forwarding table are simulated.
// A real desktop Chrome in this test owns the loopback CDP endpoint.
const fs=require('node:fs');
const path=require('node:path');
const {dir,port}=JSON.parse(process.env.GE_TEST_SYNTHETIC_ADB);
const calls=path.join(dir,'calls.txt');
const marker=path.join(dir,'fake-forward');
const remote='localabstract:webview_devtools_remote_123';
if(!/^\d{1,5}$/.test(port))throw Error('Expected synthetic loopback port');
const api=require(path.join(path.dirname(process.argv[1]),'lib','collectors.cjs'));
api.android=options=>{
  if(options.serial!=='offline-device'||options.package!=='com.example.game')throw Error('Unexpected target');
  return async(...args)=>{
    const key=args.join(' ');
    fs.appendFileSync(calls,key+'\n');
    const variant=fs.readFileSync(path.join(dir,'condition'),'utf8');
    const extra=variant==='other-user';
    const table={
      'get-state':'device',
      'shell am get-current-user':extra?'1':'0',
      'shell pm path --user 0 com.example.game':'package:/data/app/test/base.apk',
      'shell sha256sum /data/app/test/base.apk':(variant==='updated'?'b':'a').repeat(64)+'  /data/app/test/base.apk',
      'shell pm list packages -U --user 0 com.example.game':'package:com.example.game uid:10101',
      'shell ps -p 123 -o UID,PID':'UID PID\n10101 123',
      'shell pidof com.example.game':variant==='replaced'?'124':'123',
      'shell cat /proc/net/unix':'@webview_devtools_remote_123'+(variant==='ambiguous'?'\n@browser_webview_devtools_remote_123':''),
      'shell getprop ro.product.model':'neutral',
      'shell getprop ro.build.version.release':'16',
      'shell date +%s':'1790000000',
      'shell dumpsys power':'mWakefulness=Awake',
      'shell dumpsys package com.example.game':'Package [com.example.game]\n versionCode=1\n User 0: installed=true',
      'shell dumpsys activity activities':'mResumedActivity: u0 com.example.game/.Main',
      'shell dumpsys window displays':'mCurrentFocus=Window{ u0 '+(variant==='lost-focus'?'test.other':'com.example.game')+'/.Main}',
    };
    if(key==='forward tcp:0 '+remote){
      fs.writeFileSync(marker,port,{flag:'wx'});
      return Buffer.from(port);
    }
    if(key==='forward --list')return Buffer.from('offline-device tcp:0 localabstract:other\n'+
      (fs.existsSync(marker)?'offline-device tcp:'+port+' '+remote:''));
    if(key==='forward --remove tcp:'+port&&fs.readFileSync(marker,'utf8')===port){
      fs.unlinkSync(marker);
      return Buffer.alloc(0);
    }
    if(!Object.hasOwn(table,key))throw Error('Unsupported synthetic operation');
    return Buffer.from(table[key]);
  };
};
