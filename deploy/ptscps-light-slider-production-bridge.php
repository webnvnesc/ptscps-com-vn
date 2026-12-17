<?php
/**
 * Plugin Name: PTSCPS Lightweight Slider Production Bridge
 * Description: Controlled SR7-to-native WP slide migration and reversible homepage cutover. Existing SR7 records are untouched.
 * Version: 1.0.1
 */
if (!defined('ABSPATH')) exit;
$ptscps_ls_file = WP_CONTENT_DIR . '/plugins/ptscps-light-slider/ptscps-light-slider.php';
if (!is_file($ptscps_ls_file)) return;
require_once $ptscps_ls_file;

function ptscps_ls_safe_front() {
    // WordPress may treat /e as a translated front page. Cut over ONLY /.
    $uri = isset($_SERVER['REQUEST_URI']) ? (string)$_SERVER['REQUEST_URI'] : '';
    $path = wp_parse_url($uri, PHP_URL_PATH);
    return $path === '/' && is_front_page() && !is_admin() && !wp_doing_ajax()
        && !is_feed() && !is_preview() && !isset($_GET['elementor-preview'])
        && !(defined('REST_REQUEST') && REST_REQUEST)
        && !(function_exists('is_customize_preview') && is_customize_preview());
}
function ptscps_ls_active() {
    return ptscps_ls_safe_front() && (bool)get_option('ptscps_light_slider_live', false);
}
function ptscps_ls_slide_count() {
    $posts = get_posts(array(
        'post_type'=>'ptscps_slide','post_status'=>'publish','numberposts'=>25,
        'fields'=>'ids','orderby'=>'menu_order','order'=>'ASC'
    ));
    $good = 0;
    foreach ($posts as $id) {
        if (wp_attachment_is_image((int)get_post_meta($id, '_ptscps_desktop_id', true))) $good++;
    }
    return $good;
}
function ptscps_ls_remove_sr7_boot($html) {
    if (!is_string($html) || !ptscps_ls_active()) return $html;
    // SR7's inline bootstrap assumes SR7_1_1 exists. Once the DOM widget is
    // replaced, leaving it alive raises a getElementsByTagName null error.
    $html = preg_replace_callback('~<script\b[^>]*>[\s\S]*?</script>~i',
        static function ($matches) {
            $tag = $matches[0];
            if (preg_match('~<script\b[^>]*\bsrc\s*=~i', $tag)) {
                return preg_match('~\bsrc\s*=\s*(["\'])[^"\']*/revslider/[^"\']*\1~i', $tag) ? '' : $tag;
            }
            return preg_match('~(?:\bSR7\b|\b_tpt\b|\bRS_MODULES\b)~i', $tag) ? '' : $tag;
        }, $html);
    // SR7-specific font/CSS are unused on the custom hero, but keep all
    // Elementor/Jannah resources and the existing dynamic image preload.
    $html = preg_replace('~<link\b[^>]*\bhref\s*=\s*(["\'])[^"\']*/revslider/[^"\']*\1[^>]*>~i', '', $html);
    return $html;
}
/* Capture native SR7 boot emitted by wp_head, including module height,
 * core bootstrap and inline resource registrations. Nested inside the
 * existing head CSS bundling output buffers. */
add_action('wp_head', static function () {
    if (!ptscps_ls_active()) return;
    $GLOBALS['ptscps_ls_head_buffer_level'] = ob_get_level() + 1;
    ob_start();
}, -999995);
add_action('wp_head', static function () {
    if (!isset($GLOBALS['ptscps_ls_head_buffer_level']) ||
        ob_get_level() !== $GLOBALS['ptscps_ls_head_buffer_level']) return;
    unset($GLOBALS['ptscps_ls_head_buffer_level']);
    echo ptscps_ls_remove_sr7_boot(ob_get_clean());
}, 999995);
/* Slider Revolution also prints its SR7.JSON module initializer from
 * wp_footer even if the global sr7.js handle has been dequeued. */
add_action('wp_footer', static function () {
    if (!ptscps_ls_active()) return;
    $GLOBALS['ptscps_ls_footer_buffer_level'] = ob_get_level() + 1;
    ob_start();
}, -999995);
add_action('wp_footer', static function () {
    if (!isset($GLOBALS['ptscps_ls_footer_buffer_level']) ||
        ob_get_level() !== $GLOBALS['ptscps_ls_footer_buffer_level']) return;
    unset($GLOBALS['ptscps_ls_footer_buffer_level']);
    echo ptscps_ls_remove_sr7_boot(ob_get_clean());
}, 999995);
function ptscps_ls_replace_native($html) {
    if (!ptscps_ls_active() || !is_string($html)
        || false === strpos($html, '<sr7-module')
        || ptscps_ls_slide_count() < 2) return $html;
    static $busy = false;
    if ($busy) return $html;
    $busy = true;
    try {
        $new = do_shortcode('[ptscps_light_slider ratio="16/9" interval="5500"]');
        if (!is_string($new) || false === strpos($new, 'class="ptscps-light-slider"')) return $html;
        $updated = preg_replace_callback(
            '~<sr7-module\b[^>]*\bdata-id\s*=\s*(["\'])1\1[^>]*>[\s\S]*?</sr7-module>~i',
            static function ($match) use ($new) { return $new; },
            $html, 1, $matches
        );
        if ($matches !== 1 || !is_string($updated)) return $html;
        // The old SR7 Elementor widget also emits an empty layout-fix paragraph.
        // Remove it only when the custom slider has replaced SR7 on exact /.
        // Jannah's generic p margin-bottom otherwise leaves a visible gap.
        $updated = preg_replace('~<p\\s+class=(["\\\'])rs-p-wp-fix\\1\\s*>\\s*</p>~i', '', $updated);
        return ptscps_ls_remove_sr7_boot($updated);
    } finally { $busy = false; }
}
add_filter('elementor/widget/render_content', static function($content) {
    return ptscps_ls_replace_native($content);
}, PHP_INT_MAX, 1);
add_filter('elementor/frontend/the_content', 'ptscps_ls_replace_native', PHP_INT_MAX);
add_filter('the_content', 'ptscps_ls_replace_native', PHP_INT_MAX);

/* Preserve native widget source markup in WP admin/editor, but drop SR7 runtime
 * for normal homepage views with custom slider active. Other pages unchanged. */
function ptscps_ls_dequeue_sr7() {
    if (!ptscps_ls_active() || ptscps_ls_slide_count() < 2) return;
    foreach (array('sr7', 'tp-tools') as $h) {
        wp_dequeue_script($h);
    }
}
add_action('wp_enqueue_scripts', 'ptscps_ls_dequeue_sr7', 999999);
add_action('wp_print_scripts', 'ptscps_ls_dequeue_sr7', 0);
add_action('wp_print_footer_scripts', 'ptscps_ls_dequeue_sr7', 0);

/* Remove only explicit Slider Revolution links after all assets are queued.
 * Shared Elementor/Jannah/SVG icon dependencies remain untouched. */
function ptscps_ls_dequeue_sr7_css() {
    if (!ptscps_ls_active() || ptscps_ls_slide_count() < 2) return;
    global $wp_styles;
    if (!is_object($wp_styles)) return;
    foreach ((array)$wp_styles->queue as $handle) {
        $registered = $wp_styles->registered[$handle] ?? null;
        if (!$registered) continue;
        $src = (string)($registered->src ?? '');
        if (strpos($src, '/revslider/') !== false) wp_dequeue_style($handle);
    }
}
add_action('wp_print_styles', 'ptscps_ls_dequeue_sr7_css', 0);

function ptscps_ls_flush_home() {
    if (function_exists('wp_cache_clear_cache')) wp_cache_clear_cache();
}

function ptscps_ls_source_slides() {
    if (!class_exists('RevSliderSlider')) return new WP_Error('missing_sr7', 'SR7 model not available.');
    try {
        $source = new RevSliderSlider();
        $source->init_by_id(1, false);
        $slides = $source->get_slides(true);
        if (!is_array($slides) || count($slides) < 2 || count($slides) > 12)
            return new WP_Error('bad_count', 'Expected 2 to 12 published SR7 slides.');
        $rows = array();
        $site = wp_parse_url(home_url('/'));
        foreach ($slides as $index => $slide) {
            if (!is_object($slide) || !method_exists($slide, 'get_bg_layer')) {
                return new WP_Error('missing_layer', 'Unexpected SR7 slide object.');
            }
            $layer = $slide->get_bg_layer();
            $url = is_array($layer) && isset($layer['bg']['image']['src'])
                ? (string)$layer['bg']['image']['src'] : '';
            if (strpos($url, '//') === 0) $url = 'https:' . $url;
            $parsed = wp_parse_url($url);
            if (!is_array($parsed) || !is_array($site)
                || strtolower($parsed['host'] ?? '') !== strtolower($site['host'] ?? '')
                || ($parsed['scheme'] ?? '') !== 'https'
                || strpos($parsed['path'] ?? '', '/wp-content/uploads/') === false
                || !preg_match('~\.(?:jpe?g|png|webp|avif)$~i', $parsed['path'])) {
                return new WP_Error('bad_slide_url', 'Unsupported image source at slide ' . ($index+1));
            }
            $url = esc_url_raw($url);
            $attachment = attachment_url_to_postid($url);
            if (!$attachment) {
                global $wpdb;
                $relative = preg_replace('~^.*?/wp-content/uploads/~', '', $parsed['path']);
                $id = (int)$wpdb->get_var($wpdb->prepare(
                    "SELECT post_id FROM {$wpdb->postmeta} WHERE meta_key='_wp_attached_file' AND meta_value=%s LIMIT 1",
                    $relative
                ));
                $attachment = $id;
            }
            if (!$attachment || !wp_attachment_is_image($attachment))
                return new WP_Error('not_media', 'Image not found in Media Library for slide ' . ($index+1) . ': ' . basename($parsed['path']));
            $rows[] = array('image_id'=>$attachment, 'url'=>$url,
                'order'=>$index, 'source_index'=>$index+1);
        }
        return $rows;
    } catch (Throwable $err) {
        return new WP_Error('sr7_exception', 'SR7 importer failed: ' . $err->getMessage());
    }
}
add_action('admin_menu', static function () {
    add_submenu_page(
        'edit.php?post_type=ptscps_slide', 'Chuyển đổi banner SR7', 'Chuyển đổi từ SR7',
        'manage_options', 'ptscps-ls-migration', 'ptscps_ls_admin_screen'
    );
});
function ptscps_ls_admin_screen() {
    if (!current_user_can('manage_options')) wp_die('No permission');
    $rows = ptscps_ls_source_slides();
    $ready = !is_wp_error($rows);
    echo '<div class="wrap"><h1>PTSCPS – Chuyển đổi banner nhẹ</h1>';
    echo '<p><strong>Không xóa dữ liệu Slider Revolution.</strong> Chỉ thay frontend sau khi nhập thành công và bật bằng nút riêng. Có thể tắt tức thì.</p>';
    if (isset($_GET['ptscps_result'])) echo '<div class="notice notice-info"><p>' . esc_html(sanitize_text_field(wp_unslash($_GET['ptscps_result']))) . '</p></div>';
    echo '<p id="ptscps-import-status">SR7: ' . ($ready ? esc_html(count($rows)) . ' ảnh hợp lệ' : esc_html($rows->get_error_message())) . '</p>';
    echo '<p>Slide CMS đã xuất bản: <strong id="ptscps-cms-count">' . esc_html((string)ptscps_ls_slide_count()) . '</strong>.</p>';
    echo '<p>Trạng thái production: <strong id="ptscps-frontend-state">' . (get_option('ptscps_light_slider_live') ? 'Đang bật slider mới' : 'Đang dùng SR7') . '</strong></p>';
    foreach (array(
        array('ptscps_ls_import', 'Nhập ảnh và thứ tự từ SR7', 'ptscps-import-action', !$ready),
        array('ptscps_ls_enable', 'Bật slider mới trên trang chủ', 'ptscps-enable-action', ptscps_ls_slide_count()<2),
        array('ptscps_ls_disable', 'Khôi phục SR7 trên trang chủ', 'ptscps-disable-action', false)
    ) as $button) {
        echo '<form method="post" action="' . esc_url(admin_url('admin-post.php')) . '" style="display:inline-block;margin-right:10px">';
        wp_nonce_field($button[0], '_ptscps_ls_nonce');
        echo '<input type="hidden" name="action" value="' . esc_attr($button[0]) . '">';
        echo '<button type="submit" class="button button-primary" id="' . esc_attr($button[2]) . '"' . ($button[3] ? ' disabled' : '') . '>' . esc_html($button[1]) . '</button>';
        echo '</form>';
    }
    echo '<p>Danh sách slide trong CMS: <a href="' . esc_url(admin_url('edit.php?post_type=ptscps_slide')) . '">PTSCPS Slider</a>.</p></div>';
}
function ptscps_ls_authorize($action) {
    if (!current_user_can('manage_options')) wp_die('Forbidden', '', array('response'=>403));
    check_admin_referer($action, '_ptscps_ls_nonce');
}
function ptscps_ls_return($message) {
    wp_safe_redirect(add_query_arg('ptscps_result', rawurlencode($message), admin_url('edit.php?post_type=ptscps_slide&page=ptscps-ls-migration')));
    exit;
}
add_action('admin_post_ptscps_ls_import', static function () {
    ptscps_ls_authorize('ptscps_ls_import');
    if (ptscps_ls_slide_count()>0)
        ptscps_ls_return('Có slide CMS rồi; không ghi đè dữ liệu người quản trị.');
    $rows = ptscps_ls_source_slides();
    if (is_wp_error($rows)) ptscps_ls_return('Không nhập: '.$rows->get_error_message());
    $ids=array();
    foreach ($rows as $row) {
        $id = wp_insert_post(array(
            'post_type'=>'ptscps_slide', 'post_status'=>'publish',
            'post_title'=>'Banner ' . $row['source_index'],
            'menu_order'=>$row['order'], 'post_author'=>get_current_user_id()
        ), true);
        if (is_wp_error($id) || !$id) {
            foreach ($ids as $created) wp_delete_post($created, true);
            ptscps_ls_return('Nhập không thành công, đã xóa bản nhập dở.');
        }
        $ids[]=$id;
        update_post_meta($id, '_ptscps_desktop_id', $row['image_id']);
        update_post_meta($id, '_ptscps_mobile_id', 0);
        update_post_meta($id, '_ptscps_alt', '');
        update_post_meta($id, '_ptscps_href', '');
        update_post_meta($id, '_ptscps_caption', '');
        update_post_meta($id, '_ptscps_source_index', $row['source_index']);
    }
    update_option('ptscps_light_slider_source_imported', count($ids), false);
    ptscps_ls_flush_home();
    ptscps_ls_return('Nhập thành công ' . count($ids) . ' banner. Chưa bật frontend.');
});
add_action('admin_post_ptscps_ls_enable', static function () {
    ptscps_ls_authorize('ptscps_ls_enable');
    if (ptscps_ls_slide_count() < 2) ptscps_ls_return('Không đủ hai ảnh trong CMS.');
    update_option('ptscps_light_slider_live', '1', false);
    ptscps_ls_flush_home();
    ptscps_ls_return('Đã bật frontend slider nhẹ.');
});
add_action('admin_post_ptscps_ls_disable', static function () {
    ptscps_ls_authorize('ptscps_ls_disable');
    update_option('ptscps_light_slider_live', '0', false);
    ptscps_ls_flush_home();
    ptscps_ls_return('Đã khôi phục frontend SR7.');
});
