<?php
/** Run only with wp eval-file inside the disposable local QA WordPress. Outputs private session material. */
if (PHP_SAPI !== 'cli' || getenv('PVS_QA') !== '1' || get_option('siteurl') !== 'http://127.0.0.1:18872') {
    throw new RuntimeException('Refusing fixture outside the isolated QA site.');
}
$owner=get_user_by('login','pvs-qa-owner');
if (!$owner) { throw new RuntimeException('Missing disposable owner.'); }
$reader=get_user_by('login','pvs-qa-reader');
if (!$reader) { $id=wp_create_user('pvs-qa-reader',wp_generate_password(40,true,true),'reader@example.invalid'); $reader=get_user_by('id',$id); }
$reader->set_role('subscriber');
$cookies=[];
foreach (['admin'=>$owner,'reader'=>$reader] as $role=>$user) {
    $expires=time()+7200;
    $token=WP_Session_Tokens::get_instance($user->ID)->create($expires);
    $cookies[$role]=[
        // wp-admin's auth_redirect() checks the auth cookie; the front end uses logged_in.
        ['name'=>AUTH_COOKIE,'value'=>wp_generate_auth_cookie($user->ID,$expires,'auth',$token),'url'=>'http://127.0.0.1:18872','httpOnly'=>true,'secure'=>false,'sameSite'=>'Lax'],
        ['name'=>LOGGED_IN_COOKIE,'value'=>wp_generate_auth_cookie($user->ID,$expires,'logged_in',$token),'url'=>'http://127.0.0.1:18872','httpOnly'=>true,'secure'=>false,'sameSite'=>'Lax'],
        ['name'=>'wordpress_test_cookie','value'=>'WP%20Cookie%20check','url'=>'http://127.0.0.1:18872','httpOnly'=>false,'secure'=>false,'sameSite'=>'Lax'],
    ];
}
$videos=get_posts(['post_type'=>'attachment','post_mime_type'=>'video/mp4','numberposts'=>1]);
$images=get_posts(['post_type'=>'attachment','post_mime_type'=>'image/png','numberposts'=>1]);
if (!$videos || !$images) { throw new RuntimeException('Import the generated QA media first.'); }
wp_set_current_user($owner->ID);
$c=PVS_Config::defaults();$c['videoId']=$videos[0]->ID;$c['posterId']=$images[0]->ID;
$c['text']['enabled']=true;$c['text']['title']='Visual video studio';$c['text']['description']='Isolated QA video — not Portare content';
// Reuse the fixture design so repeated fixture runs do not pile up duplicates.
$existing=get_posts(['post_type'=>'pvs_design','post_status'=>['draft','publish'],'title'=>'QA public video','numberposts'=>-1]);
$designId=$existing?$existing[0]->ID:0;
$r=new WP_REST_Request('POST','/pvs/v1/designs'.($designId?'/'.$designId:''));$r->set_header('content-type','application/json');$r->set_body(wp_json_encode(['title'=>'QA public video','status'=>'publish','config'=>$c]));
$response=rest_do_request($r);
if($response->is_error())throw new RuntimeException('Fixture REST save failed.');
$design=$response->get_data();
$existingPages=get_posts(['post_type'=>'page','post_status'=>'publish','title'=>'PVS QA presentation','numberposts'=>1]);
$pageData=['post_type'=>'page','post_status'=>'publish','post_title'=>'PVS QA presentation','post_content'=>$design['shortcode'].'<p>Second independent instance</p>'.$design['shortcode']];
if($existingPages){$pageData['ID']=$existingPages[0]->ID;}
$page=wp_insert_post($pageData);
echo wp_json_encode(['cookies'=>$cookies,'videoId'=>$videos[0]->ID,'posterId'=>$images[0]->ID,'design'=>$design,'pageId'=>$page,'pageUrl'=>get_permalink($page)]);
