<?php
/**
 * Plugin Name: PTSCPS Lightweight Slider (Prototype)
 * Description: CMS-managed, progressive-enhancement image carousel with no jQuery, canvas or slider library.
 * Version: 0.1.3
 * Requires PHP: 7.4
 * Text Domain: ptscps-light-slider
 *
 * Production-capable code; migration bridge controls installation/switch separately. Do not install over Slider Revolution without an approved
 * content migration, equivalent responsive-image QA, and controlled A/B test.
 */
defined('ABSPATH') || exit;

final class PTSCPS_Light_Slider {
    private const POST_TYPE = 'ptscps_slide';
    private const NONCE_NAME = '_ptscps_slide_nonce';
    private const NONCE_ACTION = 'ptscps_save_slide';
    private const VERSION = '0.1.3';
    private static $render_count = 0;

    public static function boot(): void {
        add_action('init', [__CLASS__, 'register_type']);
        add_action('wp_enqueue_scripts', [__CLASS__, 'enqueue_critical_css'], 9);
        add_action('add_meta_boxes', [__CLASS__, 'meta_boxes']);
        add_action('save_post_' . self::POST_TYPE, [__CLASS__, 'save_slide'], 10, 2);
        add_action('transition_post_status', [__CLASS__, 'status_changed'], 10, 3);
        add_action('admin_enqueue_scripts', [__CLASS__, 'admin_assets']);
        add_shortcode('ptscps_light_slider', [__CLASS__, 'shortcode']);
    }

    /**
     * Publish the tiny critical slider CSS in <head> before the first hero
     * image paints. Enqueueing only inside a body shortcode is too late.
     * The Elementor homepage can embed the shortcode in its saved JSON;
     * we intentionally allow a ~2KB stylesheet on the home template.
     */
    public static function enqueue_critical_css(): void {
        if (is_admin() || is_feed()) {
            return;
        }
        $page = get_queried_object();
        $in_page = $page instanceof \WP_Post
            && has_shortcode((string) $page->post_content, 'ptscps_light_slider');
        if (!is_front_page() && !$in_page) {
            return;
        }
        wp_enqueue_style(
            'ptscps-light-slider',
            plugins_url('assets/slider.css', __FILE__),
            [],
            self::VERSION
        );
    }

    private static function schedule_public_cache_purge(): void {
        static $queued = false;
        if ($queued) {
            return;
        }
        $queued = true;
        add_action('shutdown', static function (): void {
            if (function_exists('wp_cache_clear_cache')) {
                wp_cache_clear_cache();
            }
        }, PHP_INT_MAX);
    }

    public static function status_changed(string $new, string $old, \WP_Post $post): void {
        if ($post->post_type !== self::POST_TYPE || $new === $old) {
            return;
        }
        if ($new === 'publish' || $old === 'publish') {
            self::schedule_public_cache_purge();
        }
    }

    public static function register_type(): void {
        register_post_type(self::POST_TYPE, [
            'labels' => [
                'name' => 'PTSCPS Slides',
                'singular_name' => 'PTSCPS Slide',
                'add_new_item' => 'Thêm slide',
                'edit_item' => 'Sửa slide',
                'menu_name' => 'PTSCPS Slider',
            ],
            'public' => false,
            'publicly_queryable' => false,
            'show_ui' => true,
            'show_in_menu' => true,
            'show_in_rest' => false,
            'menu_icon' => 'dashicons-images-alt2',
            'supports' => ['title', 'page-attributes'],
            'capability_type' => 'post',
            'map_meta_cap' => true,
            'exclude_from_search' => true,
            'rewrite' => false,
        ]);
    }

    public static function meta_boxes(): void {
        add_meta_box(
            'ptscps-light-slider-slide-media',
            'Ảnh, liên kết và nội dung slide',
            [__CLASS__, 'slide_meta_box'],
            self::POST_TYPE,
            'normal',
            'high'
        );
    }

    public static function slide_meta_box(\WP_Post $post): void {
        wp_nonce_field(self::NONCE_ACTION, self::NONCE_NAME);
        $desktop = absint(get_post_meta($post->ID, '_ptscps_desktop_id', true));
        $mobile = absint(get_post_meta($post->ID, '_ptscps_mobile_id', true));
        $url = (string) get_post_meta($post->ID, '_ptscps_href', true);
        $alt = (string) get_post_meta($post->ID, '_ptscps_alt', true);
        $caption = (string) get_post_meta($post->ID, '_ptscps_caption', true);
        $fit = (string) get_post_meta($post->ID, '_ptscps_image_fit', true);
        $fit = in_array($fit, ['contain', 'cover'], true) ? $fit : 'contain';
        echo '<p>Ảnh đầu tiên được tải trực tiếp từ HTML. Các slide còn lại chỉ tải khi cần chuyển ảnh.</p>';
        foreach ([
            'desktop' => ['Ảnh desktop', $desktop],
            'mobile' => ['Ảnh mobile (không bắt buộc)', $mobile],
        ] as $key => $args) {
            $id = $args[1];
            echo '<p><strong>' . esc_html($args[0]) . '</strong></p>';
            echo '<input class="ptscps-media-id" type="hidden" name="ptscps_' . esc_attr($key) . '_id" value="' . esc_attr((string) $id) . '">';
            echo '<span class="ptscps-media-preview" style="display:inline-block;max-width:320px">';
            if ($id) {
                echo wp_get_attachment_image($id, 'medium', false, ['style' => 'display:block;max-width:320px;height:auto']);
            }
            echo '</span> ';
            echo '<button type="button" class="button ptscps-choose-media">Chọn ảnh</button> ';
            echo '<button type="button" class="button ptscps-clear-media">Bỏ ảnh</button>';
        }
        echo '<p><label><strong>URL khi nhấn slide</strong><br>';
        echo '<input type="url" name="ptscps_href" style="width:100%" placeholder="https://..." value="' . esc_attr($url) . '"></label></p>';
        echo '<p><label><strong>Mô tả ảnh (alt)</strong><br>';
        echo '<input type="text" name="ptscps_alt" style="width:100%" value="' . esc_attr($alt) . '"></label></p>';
        echo '<p><label><strong>Chú thích ngắn</strong><br>';
        echo '<input type="text" name="ptscps_caption" style="width:100%" value="' . esc_attr($caption) . '"></label></p>';
        echo '<p><label><strong>Chế độ hiển thị ảnh</strong><br>';
        echo '<select name="ptscps_image_fit" style="min-width:220px">';
        foreach (['contain' => 'Contain – hiển thị toàn bộ ảnh', 'cover' => 'Cover – lấp đầy, có thể cắt ảnh'] as $value => $label) {
            echo '<option value="' . esc_attr($value) . '"' . selected($fit, $value, false) . '>' . esc_html($label) . '</option>';
        }
        echo '</select></label><br><small>Áp dụng riêng cho slide này. Mặc định Contain; không cần thay ảnh khi chuyển chế độ.</small></p>';
        echo '<p>Để đổi thứ tự, sửa trường <strong>Thứ tự</strong> (Order) trong phần Thuộc tính trang. Để ẩn slide, chuyển trạng thái sang Bản nháp.</p>';
    }

    public static function admin_assets(string $hook): void {
        if (!in_array($hook, ['post-new.php', 'post.php'], true)) {
            return;
        }
        $screen = get_current_screen();
        if (!$screen || $screen->post_type !== self::POST_TYPE) {
            return;
        }
        wp_enqueue_media();
        wp_enqueue_script(
            'ptscps-light-slider-admin',
            plugins_url('assets/admin.js', __FILE__),
            ['jquery'],
            self::VERSION,
            true
        );
    }

    private static function valid_image_id(int $id): int {
        if (!$id || !wp_attachment_is_image($id)) {
            return 0;
        }
        $mime = (string) get_post_mime_type($id);
        return in_array($mime, ['image/jpeg', 'image/png', 'image/webp', 'image/avif'], true) ? $id : 0;
    }

    public static function save_slide(int $post_id, \WP_Post $post): void {
        if (
            (defined('DOING_AUTOSAVE') && DOING_AUTOSAVE) ||
            wp_is_post_revision($post_id) ||
            !current_user_can('edit_post', $post_id) ||
            !isset($_POST[self::NONCE_NAME]) ||
            !wp_verify_nonce(sanitize_text_field(wp_unslash($_POST[self::NONCE_NAME])), self::NONCE_ACTION)
        ) {
            return;
        }
        foreach (['desktop', 'mobile'] as $type) {
            $key = 'ptscps_' . $type . '_id';
            $id = isset($_POST[$key]) ? absint(wp_unslash($_POST[$key])) : 0;
            update_post_meta($post_id, '_ptscps_' . $type . '_id', self::valid_image_id($id));
        }
        foreach (['href', 'alt', 'caption'] as $key) {
            $input = 'ptscps_' . $key;
            $raw = isset($_POST[$input]) && is_scalar($_POST[$input])
                ? wp_unslash($_POST[$input]) : '';
            $value = $key === 'href' ? esc_url_raw($raw) : sanitize_text_field($raw);
            update_post_meta($post_id, '_ptscps_' . $key, $value);
        }
        $fit = isset($_POST['ptscps_image_fit']) && is_scalar($_POST['ptscps_image_fit']) ? sanitize_key(wp_unslash($_POST['ptscps_image_fit'])) : 'contain';
        update_post_meta($post_id, '_ptscps_image_fit', in_array($fit, ['contain', 'cover'], true) ? $fit : 'contain');
        if ($post->post_status === 'publish') {
            self::schedule_public_cache_purge();
        }
    }

    public static function shortcode($attributes = []): string {
        $options = shortcode_atts([
            'ratio' => '16/5',
            'interval' => '5500',
            'label' => 'Banner PTSCPS',
        ], (array) $attributes, 'ptscps_light_slider');
        $interval = max(2500, min(20000, absint($options['interval'])));
        $allowed_ratios = ['16/5', '16/6', '16/7', '16/9', '21/9'];
        $ratio = in_array($options['ratio'], $allowed_ratios, true) ? $options['ratio'] : '16/5';

        $posts = get_posts([
            'post_type' => self::POST_TYPE,
            'post_status' => 'publish',
            'posts_per_page' => 12,
            'orderby' => ['menu_order' => 'ASC', 'ID' => 'ASC'],
            'suppress_filters' => false,
            'no_found_rows' => true,
        ]);
        if (!$posts) {
            return '';
        }
        $slides = [];
        foreach ($posts as $post) {
            $desktop = self::valid_image_id((int) get_post_meta($post->ID, '_ptscps_desktop_id', true));
            $mobile = self::valid_image_id((int) get_post_meta($post->ID, '_ptscps_mobile_id', true));
            if (!$desktop) {
                continue;
            }
            $slides[] = [
                'id' => $desktop,
                'mobile' => $mobile,
                'href' => (string) get_post_meta($post->ID, '_ptscps_href', true),
                'alt' => (string) get_post_meta($post->ID, '_ptscps_alt', true),
                'caption' => (string) get_post_meta($post->ID, '_ptscps_caption', true),
                'fit' => get_post_meta($post->ID, '_ptscps_image_fit', true) === 'cover' ? 'cover' : 'contain',
            ];
        }
        if (!$slides) {
            return '';
        }
        wp_enqueue_style(
            'ptscps-light-slider',
            plugins_url('assets/slider.css', __FILE__),
            [],
            self::VERSION
        );
        if (count($slides) > 1) {
            wp_enqueue_script(
                'ptscps-light-slider',
                plugins_url('assets/slider.js', __FILE__),
                [],
                self::VERSION,
                ['strategy' => 'defer', 'in_footer' => true]
            );
        }
        self::$render_count++;
        $region_id = 'ptscps-light-slider-' . self::$render_count;
        ob_start();
        echo '<section class="ptscps-light-slider" id="' . esc_attr($region_id) . '"';
        echo ' aria-roledescription="carousel" aria-label="' . esc_attr($options['label']) . '"';
        echo ' data-interval="' . esc_attr((string) $interval) . '"';
        echo ' style="--ptscps-slide-ratio:' . esc_attr($ratio) . '">';
        echo '<div class="ptscps-light-slider__track">';
        foreach ($slides as $index => $slide) {
            $first = $index === 0;
            $img = wp_get_attachment_image_src($slide['id'], 'full');
            if (!$img || !$img[0]) {
                continue;
            }
            $mobile = $slide['mobile'] ? wp_get_attachment_image_src($slide['mobile'], 'full') : null;
            $alt = $slide['alt'] ?: (string) get_post_meta($slide['id'], '_wp_attachment_image_alt', true);
            $fallback = esc_url($img[0]);
            echo '<div class="ptscps-light-slider__slide' . ($first ? ' is-active' : '') . '"';
            echo ' role="group" aria-roledescription="slide"';
            echo ' style="--ptscps-image-fit:' . esc_attr($slide['fit']) . '"';
            echo ' aria-label="' . esc_attr(($index + 1) . ' / ' . count($slides)) . '"';
            if (!$first) {
                echo ' aria-hidden="true" inert';
            }
            echo '>';
            if ($slide['href']) {
                echo '<a class="ptscps-light-slider__link" href="' . esc_url($slide['href']) . '">';
            }
            $desktop_srcset = wp_get_attachment_image_srcset($slide['id'], 'full');
            $mobile_srcset = $slide['mobile']
                ? wp_get_attachment_image_srcset($slide['mobile'], 'full') : false;
            echo '<picture>';
            if ($mobile && $mobile[0]) {
                echo '<source media="(max-width:767px)" ';
                $srcset = $mobile_srcset ?: $mobile[0];
                echo ($first ? 'srcset="' : 'data-srcset="') . esc_attr($srcset) . '" sizes="100vw">';
            }
            echo '<img alt="' . esc_attr($alt) . '" width="' . esc_attr((string) $img[1]) . '"';
            echo ' height="' . esc_attr((string) $img[2]) . '" sizes="100vw"';
            if ($first && $desktop_srcset) {
                echo ' srcset="' . esc_attr($desktop_srcset) . '"';
            }
            if (!$first && $desktop_srcset) {
                echo ' data-srcset="' . esc_attr($desktop_srcset) . '"';
            }
            if ($first) {
                echo ' src="' . $fallback . '" loading="eager" fetchpriority="high" decoding="async"';
            } else {
                // Offscreen/overlaid slides should not compete with the LCP image.
                echo ' data-src="' . $fallback . '" loading="lazy" decoding="async"';
            }
            echo '>';
            echo '</picture>';
            if ($slide['caption'] !== '') {
                echo '<span class="ptscps-light-slider__caption">' . esc_html($slide['caption']) . '</span>';
            }
            if ($slide['href']) {
                echo '</a>';
            }
            echo '</div>';
        }
        echo '</div>';
        if (count($slides) > 1) {
            echo '<div class="ptscps-light-slider__controls">';
            $chevron = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path d="m9 5 7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
            echo '<button class="ptscps-light-slider__prev" type="button" aria-label="Ảnh trước">' . $chevron . '</button>';
            echo '<button class="ptscps-light-slider__next" type="button" aria-label="Ảnh tiếp theo">' . $chevron . '</button>';
            echo '<button class="ptscps-light-slider__toggle" type="button" aria-label="Tạm dừng tự động chuyển ảnh" aria-pressed="false">Ⅱ</button>';
            echo '</div>';
        }
        echo '</section>';
        return (string) ob_get_clean();
    }
}
PTSCPS_Light_Slider::boot();
