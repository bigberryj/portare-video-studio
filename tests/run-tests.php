<?php
/** Offline bounds/security checks; real WordPress behavior separately exercised in wp-integration.php. */
function sanitize_text_field($v) { return trim(preg_replace('/[\r\n\t ]+/',' ',strip_tags($v))); }
function sanitize_textarea_field($v) { return trim(strip_tags($v)); }
require __DIR__.'/../includes/config.php';
$n=0;
function check($condition,$message) { global $n; $n++; if (!$condition) { throw new RuntimeException('FAIL '.$message); } }
$c=PVS_Config::sanitize([]); check($c===PVS_Config::sanitize($c),'normalization idempotent');
check($c['enabled']===true && $c['playback']['autoplay']===false && $c['playback']['muted']===true,'safe defaults');
foreach (['garbage','true',2,-1,[],null] as $v) {
    $c=PVS_Config::sanitize(['enabled'=>$v,'mask'=>['enabled'=>$v]]);
    check($c['enabled']===false&&$c['mask']['enabled']===false,'strict flags');
}
foreach ([true,1,'1'] as $v) { check(PVS_Config::sanitize(['enabled'=>$v])['enabled']===true,'valid flag'); }
$c=PVS_Config::sanitize(['desktop'=>['width'=>1000,'ratio'=>-1,'x'=>-50,'y'=>500,'zoom'=>20],'effects'=>['blur'=>1000,'contrast'=>-5],'text'=>['size'=>999],'shadow'=>['amount'=>999]]);
foreach (['width'=>100,'ratio'=>.5,'x'=>0,'y'=>100,'zoom'=>100] as $key=>$v) { check($c['desktop'][$key]===$v*1.0,'frame clamp '.$key); }
check($c['effects']['blur']===15.0&&$c['effects']['contrast']===0.0,'effects clamp');
check($c['text']['size']===80.0&&$c['shadow']['amount']===60.0,'style bounds');
$c=PVS_Config::sanitize(['desktop'=>['x'=>'url(evil)','zoom'=>INF],'text'=>['title'=>'<img src=x onerror=alert(1)>Hello','description'=>['bad'],'color'=>'red;position:fixed','align'=>'justify','ctaUrl'=>'javascript:alert(1)'],'mask'=>['shape'=>'url(https://evil)'],'videoId'=>-1,'posterId'=>[1],'unexpected'=>'bad']);
check($c['desktop']['x']===50.0&&$c['desktop']['zoom']===100.0,'nonfinite and injection rejected');
check($c['text']['title']==='Hello'&&$c['text']['description']==='','plain text contract');
check($c['text']['color']==='#ffffff'&&$c['text']['align']==='left','style allowlist');
check($c['text']['ctaUrl']===''&&$c['mask']['shape']==='rounded','URL and shape allowlist');
check($c['videoId']===0&&$c['posterId']===0&&!isset($c['unexpected']),'ID and key allowlist');
foreach (['//evil.example','/\\evil.example','https://u:p@example.org','data:text/html,x','javascript:alert(1)','http:evil.example',"/\nevil"] as $url) { check(PVS_Config::url($url)==='','unsafe URL '.$url); }
foreach (['/request-a-quote/#contact','https://portare.ca/features/','http://localhost/test'] as $url) { check(PVS_Config::url($url)===$url,'valid URL'); }
$c=PVS_Config::sanitize(['text'=>['title'=>str_repeat('a',300),'description'=>str_repeat('b',1100),'ctaLabel'=>str_repeat('c',100)]]);
check(strlen($c['text']['title'])===200&&strlen($c['text']['description'])===1000&&strlen($c['text']['ctaLabel'])===80,'copy bounded');
$c=PVS_Config::sanitize(['text'=>['enabled'=>false,'title'=>'Retained'],'effects'=>['enabled'=>false,'brightness'=>142],'mobile'=>['override'=>false,'x'=>23]]);
check($c['text']['title']==='Retained'&&$c['effects']['brightness']===142.0&&$c['mobile']['x']===23.0,'disabled settings retained');
foreach (['rectangle','rounded','circle','arch','slant','diamond','hexagon','blob'] as $shape) { check(PVS_Config::sanitize(['mask'=>['shape'=>$shape]])['mask']['shape']===$shape,'shape '.$shape); }
echo "PASS $n offline config/security assertions\n";
