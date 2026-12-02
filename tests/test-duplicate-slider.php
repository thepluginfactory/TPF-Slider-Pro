<?php
/**
 * Plain PHP test for TPF_Slider_Pro::ajax_duplicate_slider (CR346).
 * Run: php tests/test-duplicate-slider.php
 * Uses stubs for WordPress functions and $wpdb; no WordPress install needed.
 */

define('ABSPATH', __DIR__ . '/');

class JsonExit extends Exception {
    public $success;
    public $data;
    public function __construct($success, $data) {
        parent::__construct('json');
        $this->success = $success;
        $this->data = $data;
    }
}

function add_action() {}
function add_filter() {}
function wp_verify_nonce() { return true; }
function current_user_can() { return true; }
function current_time() { return '2026-12-02 00:00:00'; }
function wp_send_json_error($data = null) { throw new JsonExit(false, $data); }
function wp_send_json_success($data = null) { throw new JsonExit(true, $data); }

class FakeWpdb {
    public $prefix = 'wp_';
    public $insert_id = 0;
    public $sliders = array();
    public $slides = array();
    public $fail_slide_insert_at = -1; // 0-based index of slide insert that fails
    private $slide_inserts = 0;
    private $next_id = 100;

    public function prepare($sql, $arg) { return array($sql, $arg); }

    public function get_row($q) {
        $id = $q[1];
        return isset($this->sliders[$id]) ? (object) $this->sliders[$id] : null;
    }

    public function get_results($q) {
        $out = array();
        foreach ($this->slides as $s) {
            if ($s['slider_id'] == $q[1]) $out[] = (object) $s;
        }
        return $out;
    }

    public function insert($table, $data, $format = null) {
        if ($table === 'wp_tpf_slides') {
            if ($this->slide_inserts++ === $this->fail_slide_insert_at) {
                return false;
            }
            $this->slides[] = $data;
            return 1;
        }
        $id = $this->next_id++;
        $data['id'] = $id;
        $this->sliders[$id] = $data;
        $this->insert_id = $id;
        return 1;
    }

    public function delete($table, $where, $format = null) {
        $n = 0;
        if ($table === 'wp_tpf_slides') {
            foreach ($this->slides as $k => $s) {
                if ($s['slider_id'] == $where['slider_id']) { unset($this->slides[$k]); $n++; }
            }
        } elseif ($table === 'wp_tpf_sliders' && isset($this->sliders[$where['id']])) {
            unset($this->sliders[$where['id']]);
            $n = 1;
        }
        return $n;
    }
}

require __DIR__ . '/../includes/class-tpf-slider-pro.php';

function make_db() {
    $db = new FakeWpdb();
    $db->sliders[1] = array('id' => 1, 'name' => 'Home', 'settings' => '{}');
    for ($i = 0; $i < 3; $i++) {
        $db->slides[] = array(
            'slider_id' => 1, 'image_id' => $i, 'image_url' => "u$i", 'title' => "t$i",
            'subtitle' => '', 'link_url' => '', 'link_target' => '', 'link_text' => '',
            'show_enlarge' => 1, 'sort_order' => $i,
        );
    }
    return $db;
}

function run_duplicate() {
    $_POST = array('nonce' => 'x', 'slider_id' => 1);
    try {
        TPF_Slider_Pro::get_instance()->ajax_duplicate_slider();
    } catch (JsonExit $e) {
        return $e;
    }
    return null;
}

$failures = 0;
function check($cond, $msg) {
    global $failures;
    echo ($cond ? 'PASS' : 'FAIL') . ": $msg\n";
    if (!$cond) $failures++;
}

// Happy path: all slides copied, success reported.
$wpdb = make_db();
$r = run_duplicate();
check($r && $r->success === true, 'duplicate succeeds when all inserts succeed');
check(count($wpdb->slides) === 6, 'all 3 slides copied');

// A slide insert fails: must report error and roll back the partial copy.
$wpdb = make_db();
$wpdb->fail_slide_insert_at = 1;
$r = run_duplicate();
check($r && $r->success === false, 'duplicate reports error when a slide insert fails');
check(count($wpdb->sliders) === 1, 'new slider copy removed after failure');
check(count($wpdb->slides) === 3, 'already-copied slides removed after failure');

exit($failures ? 1 : 0);
