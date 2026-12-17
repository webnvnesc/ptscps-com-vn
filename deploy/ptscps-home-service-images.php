<?php
/**
 * Plugin Name: PTSCPS Homepage Service Tiles Image Optimization
 * Description: Optimize exactly four right-column homepage service images without changing Elementor content.
 * Version: 1.0.0
 */
defined('ABSPATH') || exit;
function ptscps_service_tiles_allowed(): bool {
    $path = wp_parse_url((string) ($_SERVER['REQUEST_URI'] ?? ''), PHP_URL_PATH);
    return $path === '/' && is_front_page() && !is_admin() && !wp_doing_ajax()
        && !is_feed() && !is_preview()
        && !(defined('REST_REQUEST') && REST_REQUEST)
        && !isset($_GET['elementor-preview']) && !isset($_GET['customize_changeset_uuid'])
        && !(function_exists('is_customize_preview') && is_customize_preview());
}
function ptscps_service_tiles_filter_img(string $tag): string {
    // Preserve src, srcset, original dimensions and CMS links. Restrict only
    // lazy-load and srcset size hint to the actual narrow sidebar image slot.
    $tag = preg_replace('~\s(?:loading|sizes)\s*=\s*(["\']).*?\1~i', '', $tag);
    $attrs = ' loading="lazy" sizes="(min-width:1200px) 120px, (min-width:768px) 90px, 1px"';
    return preg_replace('~\s*(/?)>$~', $attrs . '$1>', $tag, 1);
}
function ptscps_service_tiles_widget_filter($content, $widget) {
    if (!ptscps_service_tiles_allowed() || !is_string($content) || !is_object($widget)
        || !method_exists($widget, 'get_id')) return $content;
    if (!in_array((string) $widget->get_id(), array('a9bfb0d','6814a64','caa4541','f91c48b'), true)) return $content;
    return preg_replace_callback('~<img\b[^>]*>~i', static function ($m) {
        return ptscps_service_tiles_filter_img($m[0]);
    }, $content, 1);
}
add_filter('elementor/widget/render_content', 'ptscps_service_tiles_widget_filter', PHP_INT_MAX, 2);

/* Installed Elementor/Jannah sometimes bypasses the widget filter, so scope
 * a fallback to the four known homepage widget IDs in final public HTML. */
function ptscps_service_tiles_page_filter($html) {
    if (!ptscps_service_tiles_allowed() || !is_string($html)
        || false === strpos($html, 'elementor-element-e00d7ec')) return $html;
    $ids = 'a9bfb0d|6814a64|caa4541|f91c48b';
    $pattern = '~(<div\b(?=[^>]*\belementor-element-(?:' . $ids . ')\b)[^>]*>[\s\S]*?)(<img\b[^>]*>)~i';
    return preg_replace_callback($pattern, static function ($m) {
        return $m[1] . ptscps_service_tiles_filter_img($m[2]);
    }, $html);
}
add_filter('elementor/frontend/the_content', 'ptscps_service_tiles_page_filter', PHP_INT_MAX);
add_filter('the_content', 'ptscps_service_tiles_page_filter', PHP_INT_MAX);
