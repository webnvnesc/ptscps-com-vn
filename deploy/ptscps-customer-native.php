<?php
/**
 * Plugin Name: PTSCPS Native Customer Carousel Bridge
 * Description: Converts only the public homepage Elementor customer image carousel to lightweight native scrolling; Elementor remains CMS source of truth.
 * Version: 1.0.0
 */
defined('ABSPATH') || exit;
function ptscps_customer_native_enabled() {
    $path = wp_parse_url((string)($_SERVER['REQUEST_URI'] ?? ''), PHP_URL_PATH);
    return $path === '/' && is_front_page() && !is_admin() && !is_feed()
        && !is_preview() && !wp_doing_ajax()
        && !(defined('REST_REQUEST') && REST_REQUEST)
        && !isset($_GET['elementor-preview']) && !isset($_GET['customize_changeset_uuid'])
        && !(function_exists('is_customize_preview') && is_customize_preview());
}
add_action('wp_enqueue_scripts', static function () {
    if (!ptscps_customer_native_enabled()) return;
    wp_enqueue_style('ptscps-customer-native', content_url('mu-plugins/ptscps-customer-native.css'), [], '1.0.0');
    wp_enqueue_script('ptscps-customer-native', content_url('mu-plugins/ptscps-customer-native.js'), [], '1.0.0', ['strategy'=>'defer','in_footer'=>true]);
}, 9);
function ptscps_customer_native_transform($html) {
    if (!ptscps_customer_native_enabled() || !is_string($html)
        || strpos($html, 'elementor-element-ed1c7da') === false
        || strpos($html, 'elementor-image-carousel-wrapper swiper') === false) return $html;
    // Match only the customer widget's internal Swiper wrapper, leaving the
    // other Elementor widgets and the saved CMS image gallery untouched.
    $pattern = '~<div\s+class=["\']elementor-image-carousel-wrapper swiper["\'][^>]*>[\s\S]*?<div\s+class=["\']elementor-swiper-button elementor-swiper-button-next["\'][^>]*>[\s\S]*?</div>\s*</div>~i';
    $replaced = 0;
    $result = preg_replace_callback($pattern, static function ($match) use (&$replaced) {
        if ($replaced) return $match[0];
        preg_match_all('~<img\b[^>]*>~i', $match[0], $images);
        if (count($images[0]) < 2 || count($images[0]) > 100) return $match[0];
        $allowed = ['img' => [
            'src'=>true,'srcset'=>true,'sizes'=>true,'alt'=>true,'width'=>true,'height'=>true,
            'loading'=>true,'decoding'=>true,'fetchpriority'=>true,
        ]];
        $cards = '';
        foreach ($images[0] as $image) {
            // Elementor generated attachment URLs, native dimensions and
            // negotiated WebP stay unchanged; avoid duplicating image nodes.
            $image = preg_replace('~\sclass=(["\']).*?\1~i', '', $image);
            $safe_image = wp_kses($image, $allowed);
            if (strpos($safe_image, 'src=') === false) return $match[0];
            $cards .= '<div class="ptscps-customer-native__item">' . $safe_image . '</div>';
        }
        $replaced++;
        return '<div class="ptscps-customer-native" role="region" aria-roledescription="carousel" aria-label="Khách hàng" data-interval="5000">'
            . '<button class="ptscps-customer-native__arrow ptscps-customer-native__prev" type="button" aria-label="Khách hàng trước">'
            . '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7"/></svg></button>'
            . '<div class="ptscps-customer-native__track" tabindex="0" aria-label="Danh sách logo khách hàng">' . $cards . '</div>'
            . '<button class="ptscps-customer-native__arrow ptscps-customer-native__next" type="button" aria-label="Khách hàng tiếp theo">'
            . '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg></button>'
            . '</div>';
    }, $html, 1);
    if (!$replaced || !is_string($result)) return $html;
    // Prevent Elementor's image-carousel Swiper handler and motion effects from
    // initializing a widget which no longer contains a Swiper node.
    return preg_replace_callback('~<div\b[^>]*\belementor-element-ed1c7da\b[^>]*>~i',
        static function ($matches) {
            $tag = str_replace('elementor-widget-image-carousel', 'elementor-widget-ptscps-customers', $matches[0]);
            $tag = preg_replace('~\sdata-widget_type=(["\']).*?\1~i', '', $tag);
            $tag = preg_replace('~\sdata-settings=(["\']).*?\1~i', '', $tag);
            return $tag;
        }, $result, 1);
}
add_filter('elementor/frontend/the_content', 'ptscps_customer_native_transform', PHP_INT_MAX);
add_filter('the_content', 'ptscps_customer_native_transform', PHP_INT_MAX);
