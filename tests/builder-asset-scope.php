<?php
/** Scope regression: editor iframe's late shortcode loads need assets before AJAX insertion. */
require __DIR__.'/../includes/plugin.php';
$GLOBALS['pvs_can_manage']=false;$GLOBALS['pvs_assets']=[];
function current_user_can($cap,$id=0){return $GLOBALS['pvs_can_manage']&&($cap==='manage_options'||($cap==='edit_post'&&$id===30));}
function wp_enqueue_style($h){$GLOBALS['pvs_assets'][]=$h.'-css';}
function wp_enqueue_script($h){$GLOBALS['pvs_assets'][]=$h.'-js';}
$count=0;
function attempt($query,$admin,$expected){global $count;$_GET=$query;$GLOBALS['pvs_can_manage']=$admin;$GLOBALS['pvs_assets']=[];PVS_Plugin::builder_assets();$count++;if($GLOBALS['pvs_assets']!==$expected)throw new Exception('Builder scope regression '.$count);}
attempt(['is-editor-iframe'=>'1','post'=>'30'],true,[]); // Brizy absent
// Test the exact late-load scope independently of WordPress and the real builder.
define('BRIZY_VERSION','scope-fixture');
attempt([],true,[]);
attempt(['post'=>'30'],true,[]);
attempt(['is-editor-iframe'=>'1'],true,[]);
attempt(['is-editor-iframe'=>'1','post'=>'30'],false,[]);
attempt(['is-editor-iframe'=>'1','post'=>['30']],true,[]);
attempt(['is-editor-iframe'=>'1','post'=>'30garbage'],true,[]);
attempt(['is-editor-iframe'=>'1','post'=>'999'],true,[]);
attempt(['is-editor-iframe'=>'1','post'=>'30'],true,['pvs-player-css','pvs-player-js']);
echo "PASS $count Brizy iframe asset-scope assertions\n";
