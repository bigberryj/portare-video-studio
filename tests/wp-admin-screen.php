<?php
/** Real WordPress admin-screen wiring checks; disposable local environment only. */
if (PHP_SAPI!=='cli'||getenv('PVS_QA')!=='1'||get_option('siteurl')!=='http://127.0.0.1:18872') { throw new RuntimeException('QA site only.'); }
if (!function_exists('wp_enqueue_media')) { require_once ABSPATH.'wp-admin/includes/media.php'; }
$GLOBALS['pvs_assertions']=0;
function pvs_check($ok,$message) { $GLOBALS['pvs_assertions']++;if(!$ok)throw new RuntimeException('FAIL '.$message); }
$owner=get_user_by('login','pvs-qa-owner');$reader=get_user_by('login','pvs-qa-reader');
if (!$owner||!$reader) { throw new RuntimeException('Run tests/qa-fixture.php first.'); }
do_action('admin_menu');
$hook=get_plugin_page_hookname('portare-video-studio','');
pvs_check($hook==='toplevel_page_portare-video-studio','menu hook registered ('.$hook.')');

wp_set_current_user($reader->ID);
PVS_Plugin::admin_assets($hook);
pvs_check(!wp_script_is('pvs-admin','enqueued')&&!wp_style_is('pvs-admin','enqueued'),'subscriber gets no editor assets');
$denied='';
$die_handler=function() { return function($message='') { throw new RuntimeException('wp_die'); }; };
add_filter('wp_die_handler',$die_handler);
try { ob_start(); PVS_Plugin::screen(); $denied=(string)ob_get_clean(); }
catch (Throwable $e) { if (ob_get_level()>0) { ob_end_clean(); } $denied='wp_die'; }
remove_filter('wp_die_handler',$die_handler);
pvs_check($denied==='wp_die','subscriber screen aborts via wp_die');
pvs_check(strpos($denied,'id="pvs-admin"')===false,'subscriber cannot render editor mount');

wp_set_current_user($owner->ID);
PVS_Plugin::admin_assets('edit.php');
pvs_check(!wp_script_is('pvs-admin','enqueued'),'editor assets stay off unrelated admin screens');

PVS_Plugin::admin_assets($hook);
pvs_check(wp_script_is('pvs-admin','enqueued')&&wp_style_is('pvs-admin','enqueued'),'owner editor script and style enqueued');
pvs_check(wp_script_is('pvs-player','enqueued')&&wp_style_is('pvs-player','enqueued'),'shared renderer loaded first');
pvs_check(wp_script_is('media-views','enqueued'),'WordPress Media Library picker enqueued');
$registered=wp_scripts()->registered['pvs-admin']??null;
pvs_check($registered&&in_array('pvs-player',$registered->deps,true)&&in_array('media-views',$registered->deps,true),'editor depends on renderer and media views');
$before=implode("\n",(array)wp_scripts()->get_data('pvs-admin','before'));
pvs_check(strpos($before,'window.PVS_ADMIN=')!==false,'editor bootstrap data printed');
$json=json_decode(trim(substr($before,strpos($before,'=')+1),"; \n"),true);
pvs_check(is_array($json)&&!empty($json['nonce'])&&!empty($json['restUrl'])&&($json['version']??'')===PVS_VERSION,'bootstrap nonce/restUrl/version present');
pvs_check(is_array($json)&&($json['defaults']??null)===PVS_Config::defaults(),'bootstrap carries canonical defaults');
pvs_check(is_array($json)&&strpos($json['restUrl'],'http://127.0.0.1:18872')===0,'restUrl targets the QA site');
pvs_check(strpos($before,'</script>')===false,'bootstrap cannot break out of script context');

ob_start(); PVS_Plugin::screen(); $html=(string)ob_get_clean();
pvs_check(strpos($html,'id="pvs-admin"')!==false,'editor mount rendered for owner');
pvs_check(strpos($html,'<noscript>')!==false,'no-JavaScript explanation present');
pvs_check(strpos($html,'Loading visual editor')!==false,'loading placeholder present');
pvs_check(stripos($html,'Fatal error')===false&&stripos($html,'Warning:')===false,'screen renders without PHP errors');
echo 'PASS '.$GLOBALS['pvs_assertions']." real WordPress admin-screen assertions\n";
