<?php
/** Bounded, allowlisted presentation config. No arbitrary CSS, HTML or SVG. */
final class PVS_Config {
    public static function defaults(): array {
        $frame = ['width'=>100,'ratio'=>16/9,'x'=>50,'y'=>50,'zoom'=>100];
        return [
            'videoId'=>0,'posterId'=>0,'enabled'=>true,
            'desktop'=>$frame,'tablet'=>['override'=>false]+$frame,'mobile'=>['override'=>false]+$frame,
            'fit'=>'cover','framing'=>true,
            'mask'=>['enabled'=>false,'shape'=>'rounded','amount'=>12],
            'effects'=>['enabled'=>false,'brightness'=>100,'contrast'=>100,'saturation'=>100,'blur'=>0,'grayscale'=>0],
            'tint'=>['enabled'=>false,'color'=>'#000000','opacity'=>35],
            'border'=>['enabled'=>false,'color'=>'#c5a46a','width'=>2,'radius'=>12],
            'shadow'=>['enabled'=>false,'amount'=>25],
            'text'=>['enabled'=>false,'title'=>'','description'=>'','x'=>10,'y'=>65,'size'=>32,'color'=>'#ffffff','align'=>'left','background'=>true,'ctaEnabled'=>false,'ctaLabel'=>'Learn more','ctaUrl'=>''],
            'playback'=>['autoplay'=>false,'loop'=>false,'muted'=>true,'controls'=>true,'hover'=>false,'pauseOffscreen'=>true],
        ];
    }
    private static function flag($value): bool { return in_array($value, [true,1,'1'], true); }
    private static function number($value, float $min, float $max, $default): float {
        if (!is_numeric($value) || !is_finite((float)$value)) { return (float)$default; }
        return max($min,min($max,(float)$value));
    }
    public static function url($value): string {
        if (!is_string($value)) { return ''; }
        $value = trim($value);
        if (strlen($value)>2048 || preg_match('/[\x00-\x20\\\\]/', $value)) { return ''; }
        if (preg_match('~^/(?!/)~', $value)) { return $value; }
        $parts = parse_url($value);
        return is_array($parts) && in_array(strtolower($parts['scheme']??''), ['https','http'],true)
            && !empty($parts['host']) && !isset($parts['user']) && !isset($parts['pass']) ? $value : '';
    }
    public static function sanitize($input): array {
        $defaults = self::defaults(); $input = is_array($input) ? $input : [];
        $out = $defaults;
        foreach (['videoId','posterId'] as $id) {
            $v=$input[$id]??0;
            $out[$id]=is_scalar($v) && preg_match('/^\d+$/',(string)$v) ? max(0,(int)$v) : 0;
        }
        foreach (['enabled','framing'] as $key) { $out[$key]=array_key_exists($key,$input)?self::flag($input[$key]):$defaults[$key]; }
        $out['fit']=in_array($input['fit']??'', ['cover','contain'],true)?$input['fit']:'cover';
        $bounds=[
            'desktop'=>['width'=>[20,100],'ratio'=>[.5,3],'x'=>[0,100],'y'=>[0,100],'zoom'=>[100,250]],
            'tablet'=>['width'=>[20,100],'ratio'=>[.5,3],'x'=>[0,100],'y'=>[0,100],'zoom'=>[100,250]],
            'mobile'=>['width'=>[20,100],'ratio'=>[.5,3],'x'=>[0,100],'y'=>[0,100],'zoom'=>[100,250]],
            'mask'=>['amount'=>[0,50]],
            'effects'=>['brightness'=>[0,200],'contrast'=>[0,200],'saturation'=>[0,200],'blur'=>[0,15],'grayscale'=>[0,100]],
            'tint'=>['opacity'=>[0,100]],'border'=>['width'=>[0,12],'radius'=>[0,100]],
            'shadow'=>['amount'=>[0,60]],'text'=>['x'=>[0,100],'y'=>[0,100],'size'=>[12,80]],
        ];
        foreach ($defaults as $section=>$values) {
            if (!is_array($values)) { continue; }
            $raw=is_array($input[$section]??null)?$input[$section]:[];
            foreach ($values as $key=>$default) {
                $value=$raw[$key]??$default;
                if (is_bool($default)) { $out[$section][$key]=self::flag($value); }
                elseif (isset($bounds[$section][$key])) {
                    [$min,$max]=$bounds[$section][$key];
                    $out[$section][$key]=self::number($value,$min,$max,$default);
                }
                elseif ($key==='color') { $out[$section][$key]=is_string($value)&&preg_match('/^#[a-f0-9]{6}$/i',$value)?strtolower($value):$default; }
            }
        }
        $raw=is_array($input['text']??null)?$input['text']:[];
        foreach (['title'=>200,'description'=>1000,'ctaLabel'=>80] as $key=>$max) {
            $v=$raw[$key]??$defaults['text'][$key];
            $v=is_scalar($v)?(string)$v:'';
            $clean=$key==='description'?sanitize_textarea_field($v):sanitize_text_field($v);
            $out['text'][$key]=function_exists('mb_substr')?mb_substr($clean,0,$max):substr($clean,0,$max);
        }
        $out['text']['ctaUrl']=self::url($raw['ctaUrl']??'');
        $out['text']['align']=in_array($raw['align']??'', ['left','center','right'],true)?$raw['align']:'left';
        $raw=is_array($input['mask']??null)?$input['mask']:[];
        $out['mask']['shape']=in_array($raw['shape']??'', ['rectangle','rounded','circle','arch','slant','diamond','hexagon','blob'],true)?$raw['shape']:'rounded';
        return $out;
    }
}
