<?php
/**
 * TPF Slider Pro - Main Class
 */

if (!defined('ABSPATH')) {
    exit;
}

class TPF_Slider_Pro {

    /**
     * Single instance
     */
    private static $instance = null;

    /**
     * Get instance
     */
    public static function get_instance() {
        if (null === self::$instance) {
            self::$instance = new self();
        }
        return self::$instance;
    }

    /**
     * Constructor
     */
    private function __construct() {
        $this->init_hooks();
    }

    /**
     * Initialize hooks
     */
    private function init_hooks() {
        // Remove slider limit
        add_filter('tpf_slider_max_sliders', array($this, 'unlimited_sliders'));

        // Add pro settings to admin
        add_action('tpf_slider_settings_fields', array($this, 'add_pro_settings'), 10, 2);

        // Save pro settings
        add_filter('tpf_slider_save_settings', array($this, 'save_pro_settings'), 10, 2);

        // Add pro settings defaults
        add_filter('tpf_slider_settings_defaults', array($this, 'add_pro_defaults'));

        // Add pro transitions
        add_filter('tpf_slider_transitions', array($this, 'add_pro_transitions'));

        // Enqueue pro assets
        add_action('wp_enqueue_scripts', array($this, 'enqueue_pro_assets'));
        add_action('admin_enqueue_scripts', array($this, 'enqueue_admin_assets'));

        // Add pro CSS variables to slider output
        add_filter('tpf_slider_inline_styles', array($this, 'add_pro_styles'), 10, 3);

        // Modify slides_to_show for coverflow effect
        add_filter('tpf_slider_pre_render_settings', array($this, 'adjust_coverflow_settings'));

        // Add pro indicator to admin
        add_action('admin_notices', array($this, 'pro_active_notice'));

        // Add duplicate slider button to slider list
        add_action('tpf_slider_list_actions', array($this, 'add_duplicate_button'));

        // AJAX handler for duplicating sliders
        add_action('wp_ajax_tpf_duplicate_slider', array($this, 'ajax_duplicate_slider'));
    }

    /**
     * Remove slider limit - return unlimited
     */
    public function unlimited_sliders($limit) {
        return PHP_INT_MAX;
    }

    /**
     * Add pro settings defaults
     */
    public function add_pro_defaults($defaults) {
        $defaults['title_color'] = '#ffffff';
        $defaults['subtitle_color'] = '#ffffff';
        $defaults['button_bg_color'] = '#ffffff';
        $defaults['button_text_color'] = '#333333';
        $defaults['arrow_bg_color'] = '#ffffff';
        $defaults['arrow_icon_color'] = '#333333';
        return $defaults;
    }

    /**
     * Add pro transitions
     */
    public function add_pro_transitions($transitions) {
        $transitions['coverflow'] = '3D Coverflow';
        $transitions['flip'] = '3D Flip';
        $transitions['cube'] = '3D Cube';
        return $transitions;
    }

    /**
     * Add pro settings fields to admin
     */
    public function add_pro_settings($settings, $slider_id) {
        ?>
        <tr>
            <th colspan="2" style="padding-top: 20px; border-top: 1px solid #f0f0f1;">
                <span class="dashicons dashicons-star-filled" style="color: #f0b849;"></span>
                Pro Settings
            </th>
        </tr>
        <tr>
            <th>Title Color</th>
            <td>
                <input type="text" name="title_color" value="<?php echo esc_attr($settings['title_color']); ?>" class="tpf-color-picker">
            </td>
        </tr>
        <tr>
            <th>Subtitle Color</th>
            <td>
                <input type="text" name="subtitle_color" value="<?php echo esc_attr($settings['subtitle_color']); ?>" class="tpf-color-picker">
            </td>
        </tr>
        <tr>
            <th>Link Button Color</th>
            <td>
                <input type="text" name="button_bg_color" value="<?php echo esc_attr($settings['button_bg_color']); ?>" class="tpf-color-picker">
            </td>
        </tr>
        <tr>
            <th>Link Text Color</th>
            <td>
                <input type="text" name="button_text_color" value="<?php echo esc_attr($settings['button_text_color']); ?>" class="tpf-color-picker">
            </td>
        </tr>
        <tr>
            <th>Arrow Button Color</th>
            <td>
                <input type="text" name="arrow_bg_color" value="<?php echo esc_attr($settings['arrow_bg_color']); ?>" class="tpf-color-picker">
            </td>
        </tr>
        <tr>
            <th>Arrow Color</th>
            <td>
                <input type="text" name="arrow_icon_color" value="<?php echo esc_attr($settings['arrow_icon_color']); ?>" class="tpf-color-picker">
            </td>
        </tr>
        <?php
    }

    /**
     * Save pro settings
     */
    public function save_pro_settings($settings, $post_data) {
        $settings['title_color'] = isset($post_data['title_color']) ? sanitize_hex_color($post_data['title_color']) : '#ffffff';
        $settings['subtitle_color'] = isset($post_data['subtitle_color']) ? sanitize_hex_color($post_data['subtitle_color']) : '#ffffff';
        $settings['button_bg_color'] = isset($post_data['button_bg_color']) ? sanitize_hex_color($post_data['button_bg_color']) : '#ffffff';
        $settings['button_text_color'] = isset($post_data['button_text_color']) ? sanitize_hex_color($post_data['button_text_color']) : '#333333';
        $settings['arrow_bg_color'] = isset($post_data['arrow_bg_color']) ? sanitize_hex_color($post_data['arrow_bg_color']) : '#ffffff';
        $settings['arrow_icon_color'] = isset($post_data['arrow_icon_color']) ? sanitize_hex_color($post_data['arrow_icon_color']) : '#333333';
        return $settings;
    }

    /**
     * Add pro inline styles to slider
     */
    public function add_pro_styles($styles, $settings, $unique_id) {
        $pro_styles = "
            #{$unique_id} .tpf-slide-title {
                color: {$settings['title_color']} !important;
            }
            #{$unique_id} .tpf-slide-subtitle {
                color: {$settings['subtitle_color']} !important;
            }
            #{$unique_id} .tpf-slide-button {
                background: {$settings['button_bg_color']} !important;
                color: {$settings['button_text_color']} !important;
            }
            #{$unique_id} .tpf-arrow {
                background: {$settings['arrow_bg_color']} !important;
            }
            #{$unique_id} .tpf-arrow:hover {
                background: {$settings['arrow_bg_color']} !important;
                filter: brightness(0.95);
            }
            #{$unique_id} .tpf-arrow svg {
                stroke: {$settings['arrow_icon_color']} !important;
            }
        ";
        return $styles . $pro_styles;
    }

    /**
     * Adjust settings for coverflow effect
     * Coverflow handles its own layout - force slides_to_show to 1
     * so the base slider doesn't interfere
     */
    public function adjust_coverflow_settings($settings) {
        if (isset($settings['transition']) && $settings['transition'] === 'coverflow') {
            // Coverflow manages its own display - set to 1 to avoid carousel mode interference
            $settings['slides_to_show'] = 1;
        }
        return $settings;
    }

    /**
     * Enqueue pro frontend assets
     */
    public function enqueue_pro_assets() {
        wp_enqueue_style(
            'tpf-slider-pro',
            TPF_SLIDER_PRO_PLUGIN_URL . 'assets/css/slider-pro.css',
            array('tpf-slider'),
            TPF_SLIDER_PRO_VERSION
        );

        wp_enqueue_script(
            'tpf-slider-pro',
            TPF_SLIDER_PRO_PLUGIN_URL . 'assets/js/slider-pro.js',
            array('tpf-slider'),
            TPF_SLIDER_PRO_VERSION,
            true
        );
    }

    /**
     * Enqueue pro admin assets
     */
    public function enqueue_admin_assets($hook) {
        if (strpos($hook, 'tpf-slider') === false) {
            return;
        }

        // Enqueue WordPress color picker
        wp_enqueue_style('wp-color-picker');

        wp_enqueue_style(
            'tpf-slider-pro-admin',
            TPF_SLIDER_PRO_PLUGIN_URL . 'assets/css/admin-pro.css',
            array('tpf-slider-admin', 'wp-color-picker'),
            TPF_SLIDER_PRO_VERSION
        );

        wp_enqueue_script(
            'tpf-slider-pro-admin',
            TPF_SLIDER_PRO_PLUGIN_URL . 'assets/js/admin-pro.js',
            array('jquery', 'wp-color-picker'),
            TPF_SLIDER_PRO_VERSION,
            true
        );
    }

    /**
     * Show pro active notice (once)
     */
    public function pro_active_notice() {
        $screen = get_current_screen();
        if (strpos($screen->id, 'tpf-slider') === false) {
            return;
        }

        if (get_transient('tpf_slider_pro_activated')) {
            return;
        }

        // Only show once per session
        if (!get_option('tpf_slider_pro_notice_shown')) {
            update_option('tpf_slider_pro_notice_shown', true);
            ?>
            <div class="notice notice-success is-dismissible">
                <p><span class="dashicons dashicons-star-filled" style="color: #f0b849;"></span> <strong>TPF Slider Pro</strong> is active! You now have unlimited sliders, 3D effects, and color customization options.</p>
            </div>
            <?php
        }
    }

    /**
     * Add duplicate button to slider list
     */
    public function add_duplicate_button($slider) {
        ?>
        <button type="button" class="button button-small tpf-duplicate-slider" data-id="<?php echo esc_attr($slider->id); ?>">
            <span class="dashicons dashicons-admin-page" style="font-size: 14px; line-height: 1.4;"></span> Duplicate
        </button>
        <?php
    }

    /**
     * AJAX handler for duplicating a slider
     */
    public function ajax_duplicate_slider() {
        // Verify nonce
        if (!isset($_POST['nonce']) || !wp_verify_nonce($_POST['nonce'], 'tpf_slider_nonce')) {
            wp_send_json_error('Invalid nonce');
        }

        // Check permissions
        if (!current_user_can('manage_options')) {
            wp_send_json_error('Permission denied');
        }

        // Get slider ID
        $slider_id = isset($_POST['slider_id']) ? intval($_POST['slider_id']) : 0;
        if (!$slider_id) {
            wp_send_json_error('Invalid slider ID');
        }

        global $wpdb;
        $sliders_table = $wpdb->prefix . 'tpf_sliders';
        $slides_table = $wpdb->prefix . 'tpf_slides';

        // Get original slider
        $original_slider = $wpdb->get_row($wpdb->prepare(
            "SELECT * FROM $sliders_table WHERE id = %d",
            $slider_id
        ));

        if (!$original_slider) {
            wp_send_json_error('Slider not found');
        }

        // Create new slider with "(Copy)" appended to name
        $new_name = $original_slider->name . ' (Copy)';
        $wpdb->insert(
            $sliders_table,
            array(
                'name' => $new_name,
                'settings' => $original_slider->settings,
                'created_at' => current_time('mysql')
            ),
            array('%s', '%s', '%s')
        );

        $new_slider_id = $wpdb->insert_id;

        if (!$new_slider_id) {
            wp_send_json_error('Failed to create slider copy');
        }

        // Get original slides
        $original_slides = $wpdb->get_results($wpdb->prepare(
            "SELECT * FROM $slides_table WHERE slider_id = %d ORDER BY sort_order ASC",
            $slider_id
        ));

        // Duplicate all slides
        foreach ($original_slides as $slide) {
            $inserted = $wpdb->insert(
                $slides_table,
                array(
                    'slider_id' => $new_slider_id,
                    'image_id' => $slide->image_id,
                    'image_url' => $slide->image_url,
                    'title' => $slide->title,
                    'subtitle' => $slide->subtitle,
                    'link_url' => $slide->link_url,
                    'link_target' => $slide->link_target,
                    'link_text' => $slide->link_text,
                    'show_enlarge' => $slide->show_enlarge,
                    'sort_order' => $slide->sort_order,
                    'created_at' => current_time('mysql')
                ),
                array('%d', '%d', '%s', '%s', '%s', '%s', '%s', '%s', '%d', '%d', '%s')
            );

            if (false === $inserted) {
                // Roll back the partial copy so the admin is not left with a slider missing slides
                $wpdb->delete($slides_table, array('slider_id' => $new_slider_id), array('%d'));
                $wpdb->delete($sliders_table, array('id' => $new_slider_id), array('%d'));
                wp_send_json_error('Failed to copy slides; the slider was not duplicated');
            }
        }

        wp_send_json_success(array(
            'message' => 'Slider duplicated successfully',
            'new_slider_id' => $new_slider_id,
            'new_name' => $new_name
        ));
    }
}
