<?php
/** WordPress integration: isolated designs, private editing API, explicit shortcodes. */
final class PVS_Plugin {
    const TYPE = 'pvs_design';
    const META = '_pvs_config';
    public static function boot(): void {
        add_action('init', [self::class,'register']);
        add_action('admin_menu', [self::class,'menu']);
        add_action('admin_enqueue_scripts', [self::class,'admin_assets']);
        add_action('wp_enqueue_scripts', [self::class,'builder_assets']);
        add_action('rest_api_init', [self::class,'routes']);
        add_shortcode('portare_video', [self::class,'shortcode']);
    }
    public static function register(): void {
        register_post_type(self::TYPE, [
            'label'=>'Video Designs','public'=>false,'publicly_queryable'=>false,
            'show_ui'=>false,'show_in_rest'=>false,'rewrite'=>false,'supports'=>['title'],
            'can_export'=>true,'delete_with_user'=>false,
        ]);
        wp_register_style('pvs-player', plugins_url('assets/player.css',PVS_FILE),[],PVS_VERSION);
        wp_register_script('pvs-player',plugins_url('assets/player.js',PVS_FILE),[],PVS_VERSION,true);
    }
    public static function permitted(): bool { return current_user_can('manage_options'); }
    /** Brizy fetches shortcode HTML after the iframe footer has already printed. */
    public static function builder_assets(): void {
        if (!defined('BRIZY_VERSION') || !isset($_GET['is-editor-iframe'],$_GET['post']) || !self::permitted()) { return; }
        $post=$_GET['post'];
        if (!is_scalar($post) || !preg_match('/^[1-9]\d*$/',(string)$post) || !current_user_can('edit_post',(int)$post)) { return; }
        wp_enqueue_style('pvs-player');
        wp_enqueue_script('pvs-player');
    }
    public static function menu(): void {
        add_menu_page('Portare Video Studio','Video Studio','manage_options','portare-video-studio',[self::class,'screen'],'dashicons-video-alt3',58);
    }
    public static function screen(): void {
        if (!self::permitted()) { wp_die(esc_html__('Not permitted.','portare-video-studio')); }
        echo '<div class="wrap"><h1>Portare Video Studio <small>'.esc_html(PVS_VERSION).'</small></h1><div id="pvs-admin"><p>Loading visual editor…</p></div><noscript>The visual editor requires JavaScript.</noscript></div>';
    }
    public static function admin_assets($hook): void {
        if ($hook!=='toplevel_page_portare-video-studio' || !self::permitted()) { return; }
        wp_enqueue_media(); wp_enqueue_style('pvs-player'); wp_enqueue_script('pvs-player');
        wp_enqueue_style('pvs-admin',plugins_url('assets/admin.css',PVS_FILE),['pvs-player'],PVS_VERSION);
        wp_enqueue_script('pvs-admin',plugins_url('assets/admin.js',PVS_FILE),['pvs-player','media-views'],PVS_VERSION,true);
        wp_add_inline_script('pvs-admin','window.PVS_ADMIN='.wp_json_encode([
            'restUrl'=>esc_url_raw(rest_url('pvs/v1/')),'nonce'=>wp_create_nonce('wp_rest'),
            'version'=>PVS_VERSION,'defaults'=>PVS_Config::defaults(),
        ],JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_APOS|JSON_HEX_QUOT).';','before');
    }
    public static function routes(): void {
        $permission=[self::class,'permitted'];
        register_rest_route('pvs/v1','/designs',[
            ['methods'=>'GET','callback'=>[self::class,'list_designs'],'permission_callback'=>$permission],
            ['methods'=>'POST','callback'=>[self::class,'save'],'permission_callback'=>$permission],
        ]);
        register_rest_route('pvs/v1','/designs/(?P<id>\d+)',[
            ['methods'=>'GET','callback'=>[self::class,'get'],'permission_callback'=>$permission],
            ['methods'=>'POST','callback'=>[self::class,'save'],'permission_callback'=>$permission],
        ]);
    }
    private static function error(string $code,string $message,int $status=400): WP_Error { return new WP_Error($code,$message,['status'=>$status]); }
    private static function post(int $id) {
        $post=get_post($id);
        return $post && $post->post_type===self::TYPE && in_array($post->post_status,['draft','publish'],true)?$post:null;
    }
    public static function media(int $id,string $kind): ?array {
        if (!$id || get_post_type($id)!=='attachment') { return null; }
        $mime=(string)get_post_mime_type($id);
        $types=$kind==='video'?['video/mp4','video/webm','video/ogg']:['image/jpeg','image/png','image/webp','image/avif','image/gif'];
        if (!in_array($mime,$types,true)) { return null; }
        $url=wp_get_attachment_url($id);
        if (!$url || !preg_match('~^https?://~i',$url)) { return null; }
        return ['id'=>$id,'url'=>esc_url_raw($url),'type'=>$mime,'title'=>get_the_title($id)];
    }
    private static function record($post): array {
        $c=PVS_Config::sanitize(get_post_meta($post->ID,self::META,true));
        return ['id'=>(int)$post->ID,'title'=>$post->post_title,'status'=>$post->post_status,'config'=>$c,
            'media'=>['video'=>self::media($c['videoId'],'video'),'poster'=>self::media($c['posterId'],'image')],
            'shortcode'=>'[portare_video id="'.(int)$post->ID.'"]'];
    }
    public static function list_designs(): array {
        $posts=get_posts(['post_type'=>self::TYPE,'post_status'=>['draft','publish'],'numberposts'=>200,'orderby'=>'modified','order'=>'DESC']);
        return array_map([self::class,'record'],$posts);
    }
    public static function get($request) {
        $post=self::post((int)$request['id']);
        return $post?self::record($post):self::error('pvs_not_found','Video design not found.',404);
    }
    public static function save($request) {
        $id=(int)($request['id']??0);
        if ($id && !self::post($id)) { return self::error('pvs_not_found','Video design not found.',404); }
        $data=$request->get_json_params();
        if (!is_array($data) || !is_array($data['config']??null)) { return self::error('pvs_config','A valid design configuration is required.'); }
        $title=is_string($data['title']??null)?sanitize_text_field($data['title']):'';
        $title=function_exists('mb_substr')?mb_substr($title,0,200):substr($title,0,200);
        if (trim($title)==='') { return self::error('pvs_title','Give this design a name before saving.'); }
        $status=$data['status']??'draft';
        if (!in_array($status,['draft','publish'],true)) { return self::error('pvs_status','Choose draft or published.'); }
        $config=PVS_Config::sanitize($data['config']);
        if ($config['videoId'] && !self::media($config['videoId'],'video')) { return self::error('pvs_video','Choose an MP4, WebM or Ogg video from the Media Library.'); }
        if ($config['posterId'] && !self::media($config['posterId'],'image')) { return self::error('pvs_poster','Choose a supported poster image from the Media Library.'); }
        if ($status==='publish' && !$config['videoId']) { return self::error('pvs_video','Select a video before publishing.'); }
        $text=$data['config']['text']??[];
        if (is_array($text) && !empty($text['ctaUrl']) && !$config['text']['ctaUrl']) { return self::error('pvs_link','Use an https:// or http:// link, or a site path beginning with one /.'); }
        $saved=wp_insert_post(wp_slash(['ID'=>$id,'post_type'=>self::TYPE,'post_status'=>$status,'post_title'=>$title,'meta_input'=>[self::META=>$config]]),true);
        if (is_wp_error($saved)) { return self::error('pvs_save','Could not save the video design. Please retry.',500); }
        $stored=get_post_meta($saved,self::META,true);
        if ($stored!=$config) { return self::error('pvs_persist','Design settings could not be verified after saving. Reload before retrying.',500); }
        return self::record(get_post($saved));
    }
    public static function shortcode($atts): string {
        $atts=shortcode_atts(['id'=>''],$atts,'portare_video');
        if (!is_scalar($atts['id']) || !preg_match('/^[1-9]\d*$/',(string)$atts['id'])) { return ''; }
        $post=self::post((int)$atts['id']);
        if (!$post || $post->post_status!=='publish') { return ''; }
        $record=self::record($post); $c=$record['config'];
        if (!$c['enabled']) { return ''; }
        wp_enqueue_style('pvs-player'); wp_enqueue_script('pvs-player');
        // Shortcodes can render after wp_head. Print an enqueued stylesheet once if necessary.
        $style='';
        if (did_action('wp_head') && !wp_style_is('pvs-player','done')) {
            ob_start(); wp_print_styles('pvs-player'); $style=ob_get_clean();
        }
        $payload=['config'=>$c,'media'=>$record['media']];
        $json=wp_json_encode($payload,JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_APOS|JSON_HEX_QUOT);
        $label=$c['text']['title']?:$record['title'];
        return $style.'<div class="pvs-root" role="region" aria-label="'.esc_attr($label).'" data-pvs="'.esc_attr($json).'"><noscript>Enable JavaScript to view this video presentation.</noscript></div>';
    }
}
