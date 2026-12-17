<?php
/**
 * Plugin Name: PTSCPS Seasonal Banner Visibility
 * Description: Avoid delivering the archived seasonal Elementor image when switched off in CMS.
 * Version: 1.0.0
 */
defined('ABSPATH') || exit;
const PTSCPS_SEASONAL_OPTION = 'ptscps_seasonal_banner_enabled';
function ptscps_seasonal_active(): bool {
    return get_option(PTSCPS_SEASONAL_OPTION, '0') === '1';
}
function ptscps_seasonal_public(): bool {
    if (is_admin() || is_feed() || is_preview() || wp_doing_ajax()
        || (defined('REST_REQUEST') && REST_REQUEST)
        || isset($_GET['elementor-preview']) || isset($_GET['customize_changeset_uuid'])
        || (function_exists('is_customize_preview') && is_customize_preview())) {
        return false;
    }
    return is_front_page();
}
add_action('admin_menu', static function () {
    add_options_page('Banner Giáng sinh', 'Banner Giáng sinh', 'manage_options',
        'ptscps-seasonal-banner', 'ptscps_seasonal_settings_page');
});
function ptscps_seasonal_settings_page(): void {
    if (!current_user_can('manage_options')) return;
    if (isset($_POST['ptscps_seasonal_submit'])) {
        check_admin_referer('ptscps_seasonal_save');
        $state = isset($_POST['ptscps_seasonal_enabled']) && $_POST['ptscps_seasonal_enabled'] === '1' ? '1' : '0';
        update_option(PTSCPS_SEASONAL_OPTION, $state, false);
        if (function_exists('wp_cache_clear_cache')) {
            wp_cache_clear_cache();
        }
        echo '<div class="notice notice-success"><p>Đã lưu. Nếu website dùng cache ngoài WordPress, hãy xóa cache HTML để thay đổi xuất hiện ngay.</p></div>';
    }
    echo '<div class="wrap"><h1>Banner Giáng sinh — Trang chủ</h1>';
    echo '<p>Widget Elementor <code>f8cc42a</code>; ảnh thư viện <code>5039</code>. Khi tắt, mã HTML của widget không được gửi tới trang chủ công khai, nhưng ảnh và widget vẫn có thể chỉnh sửa trong Elementor.</p>';
    echo '<form method="post">';
    wp_nonce_field('ptscps_seasonal_save');
    echo '<label><input type="checkbox" name="ptscps_seasonal_enabled" value="1" '
        . checked(ptscps_seasonal_active(), true, false) . '> Bật banner Giáng sinh trên trang chủ</label>';
    echo '<p><button type="submit" name="ptscps_seasonal_submit" class="button button-primary">Lưu trạng thái</button></p></form>';
    echo '<p>Trạng thái mặc định: <strong>Tắt</strong>. Không xóa ảnh trong Media Library.</p></div>';
}
function ptscps_seasonal_widget_filter($content, $widget) {
    if (!ptscps_seasonal_public() || ptscps_seasonal_active()
        || !is_object($widget) || !method_exists($widget, 'get_id')) return $content;
    return (string)$widget->get_id() === 'f8cc42a' ? '' : $content;
}
add_filter('elementor/widget/render_content', 'ptscps_seasonal_widget_filter', PHP_INT_MAX, 2);
/* Elementor's final page content may be cached separately from widget
 * render_content. Remove the one known simple image widget from final HTML
 * if it remains; do not alter unrelated images or Elementor page data.
 */
function ptscps_seasonal_content_filter($html) {
    if (!ptscps_seasonal_public() || ptscps_seasonal_active() || !is_string($html)
        || strpos($html, 'elementor-element-f8cc42a') === false) return $html;
    $pattern = '~<div\b(?=[^>]*\belementor-element-f8cc42a\b)[^>]*>\s*'
        . '<div\b(?=[^>]*\belementor-widget-container\b)[^>]*>\s*'
        . '(?:<a\b[^>]*>\s*)?'
        . '<img\b(?=[^>]*\bwp-image-5039\b)[^>]*>\s*'
        . '(?:</a>\s*)?</div>\s*</div>~is';
    return preg_replace($pattern, '', $html, 1);
}
add_filter('elementor/frontend/the_content', 'ptscps_seasonal_content_filter', PHP_INT_MAX);
add_filter('the_content', 'ptscps_seasonal_content_filter', PHP_INT_MAX);
