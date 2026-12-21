<?php
/** Real WordPress API/storage tests; disposable local environment only. */
if (PHP_SAPI!=='cli'||getenv('PVS_QA')!=='1'||get_option('siteurl')!=='http://127.0.0.1:18872') { throw new RuntimeException('QA site only.'); }
$GLOBALS['pvs_assertions']=0;$owned=[];$ownedPages=[];
function pvs_check($ok,$message) { $GLOBALS['pvs_assertions']++;if(!$ok)throw new RuntimeException('FAIL '.$message); }
function pvs_request($method,$path,$body=null) {
    $r=new WP_REST_Request($method,'/pvs/v1/'.$path);
    if($body!==null){$r->set_header('content-type','application/json');$r->set_body(wp_json_encode($body));}
    return rest_do_request($r);
}
try {
    wp_set_current_user(0);pvs_check(pvs_request('GET','designs')->get_status()===401,'anonymous editor denied');
    wp_set_current_user(get_user_by('login','pvs-qa-reader')->ID);pvs_check(pvs_request('GET','designs')->get_status()===403,'subscriber editor denied');
    wp_set_current_user(get_user_by('login','pvs-qa-owner')->ID);
    // Look the QA media up by type so the test does not depend on attachment IDs.
    $vid=(int)get_posts(['post_type'=>'attachment','post_mime_type'=>'video/mp4','numberposts'=>1,'fields'=>'ids'])[0];
    $img=(int)get_posts(['post_type'=>'attachment','post_mime_type'=>'image/png','numberposts'=>1,'fields'=>'ids'])[0];
    pvs_check($vid>0&&$img>0,'QA media present');
    $other=wp_insert_post(['post_type'=>'page','post_status'=>'publish','post_title'=>'PVS unrelated QA page','post_content'=>'Untouched']);
    $ownedPages[]=$other;
    $c=PVS_Config::defaults();
    pvs_check(pvs_request('POST','designs',['title'=>'No source','status'=>'publish','config'=>$c])->get_status()===400,'publish requires video');
    pvs_check(pvs_request('POST','designs',['title'=>'','config'=>$c])->get_status()===400,'empty name rejected');
    pvs_check(pvs_request('POST','designs',['title'=>'Wrong status','status'=>'private','config'=>$c])->get_status()===400,'unknown status rejected');
    pvs_check(pvs_request('POST','designs',['title'=>'bad','config'=>[],'status'=>[]])->get_status()===400,'array status safely rejected');
    $c['videoId']=$img;pvs_check(pvs_request('POST','designs',['title'=>'Image source','config'=>$c])->get_status()===400,'image cannot be video');
    $c['videoId']=$vid;$c['posterId']=$vid;pvs_check(pvs_request('POST','designs',['title'=>'Video poster','config'=>$c])->get_status()===400,'video cannot be poster');
    $c['posterId']=$img;$c['text']['ctaUrl']='javascript:alert(1)';pvs_check(pvs_request('POST','designs',['title'=>'URL','config'=>$c])->get_status()===400,'unsafe CTA rejected visibly');
    $c['text']['ctaUrl']='https://portare.ca/features/';$c['text']['title']='Literal </script> title';$c['text']['enabled']=true;$c['text']['description']='Line one'."\n".'Line two';
    $c['mask']=['enabled'=>true,'shape'=>'arch','amount'=>18];$c['mobile']['override']=true;$c['mobile']['ratio']=1;$c['mobile']['x']=24;
    $r=pvs_request('POST','designs',['title'=>"QA test O\'Brien",'status'=>'draft','config'=>$c]);pvs_check($r->get_status()===200,'draft save');
    $d=$r->get_data();$owned[]=$d['id'];
    pvs_check($d['title']==="QA test O\'Brien",'title slashes preserved');pvs_check($d['config']['mask']['shape']==='arch'&&$d['config']['mobile']['x']===24.0,'config save readback');
    pvs_check($d['config']['text']['description']==="Line one\nLine two",'multiline preserved');
    pvs_check(do_shortcode($d['shortcode'])==='','draft hidden anonymously');
    $c['text']['ctaUrl']='/features/';$r=pvs_request('POST','designs/'.$d['id'],['title'=>'QA published','status'=>'publish','config'=>$c]);pvs_check($r->get_status()===200,'publish');
    $d=$r->get_data();wp_set_current_user(0);$html=do_shortcode($d['shortcode']);
    pvs_check(strpos($html,'data-pvs=')!==false,'arbitrary page shortcode emits presentation');
    pvs_check(strpos($html,'</script>')===false,'payload safe in HTML attribute');
    pvs_check(do_shortcode('[portare_video id="-1"]')===''&&do_shortcode('[portare_video id="6junk"]')==='','invalid IDs hidden');
    wp_set_current_user(get_user_by('login','pvs-qa-owner')->ID);
    $c['enabled']=false;pvs_check(pvs_request('POST','designs/'.$d['id'],['title'=>'QA disabled','status'=>'publish','config'=>$c])->get_status()===200,'disable save');
    pvs_check(do_shortcode($d['shortcode'])==='','master off hides design');
    pvs_check(pvs_request('POST','designs/'.$other,['title'=>'Never change page','status'=>'publish','config'=>$c])->get_status()===404,'cannot edit another post type');
    pvs_check(get_post($other)->post_title==='PVS unrelated QA page'&&get_post($other)->post_content==='Untouched','unrelated page preserved');
    pvs_check(pvs_request('GET','designs/999999')->get_status()===404,'missing design 404');
    pvs_check(count(pvs_request('GET','designs')->get_data())>=2,'list includes saved designs');
    echo 'PASS '.$GLOBALS['pvs_assertions']." real WordPress REST/storage/security assertions\n";
} finally { foreach(array_merge($owned,$ownedPages) as $id)wp_delete_post($id,true); }
