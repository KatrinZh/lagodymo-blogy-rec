<?php
/**
 * Адмін-панель сторінки «Лагодимо блоги».
 * Зберігає налаштування в ../data/content.json, файли — в ../uploads/.
 * Пароль задається під час першого входу й зберігається як хеш у ../data/auth.php.
 */
declare(strict_types=1);

const SITE_ROOT    = __DIR__ . '/..';
const CONTENT_FILE = SITE_ROOT . '/data/content.json';
const AUTH_FILE    = SITE_ROOT . '/data/auth.php';
const UPLOAD_DIR   = SITE_ROOT . '/uploads';
const UPLOAD_URL   = 'uploads/';
const TZ           = 'Europe/Kyiv';
const ALLOWED_EXT  = ['mp4', 'webm', 'mov', 'm4v', 'pdf', 'jpg', 'jpeg', 'png', 'webp', 'gif',
                      'zip', 'ppt', 'pptx', 'key', 'doc', 'docx', 'xls', 'xlsx', 'txt', 'mp3', 'm4a'];

session_set_cookie_params([
    'httponly' => true,
    'samesite' => 'Strict',
    'secure'   => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
]);
session_name('lagodymo_admin');
session_start();
header('X-Frame-Options: DENY');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: same-origin');
header('Cache-Control: no-store');

function h(?string $s): string { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }

function csrf(): string {
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
    return $_SESSION['csrf'];
}
function check_csrf(): void {
    if (!hash_equals($_SESSION['csrf'] ?? '', (string)($_POST['csrf'] ?? ''))) {
        http_response_code(400);
        exit('Сесія застаріла. Оновіть сторінку й спробуйте ще раз.');
    }
}

function password_hash_stored(): ?string {
    if (!is_file(AUTH_FILE)) return null;
    $v = include AUTH_FILE;
    return is_string($v) && $v !== '' ? $v : null;
}

function write_atomic(string $file, string $data): bool {
    $tmp = $file . '.tmp-' . bin2hex(random_bytes(4));
    if (@file_put_contents($tmp, $data, LOCK_EX) === false) return false;
    if (!@rename($tmp, $file)) { @unlink($tmp); return false; }
    return true;
}

function load_content(): array {
    $raw = @file_get_contents(CONTENT_FILE);
    $c = $raw ? json_decode($raw, true) : null;
    return is_array($c) ? $c : [];
}

function ini_bytes(string $v): int {
    $v = trim($v); $n = (int)$v; $u = strtolower(substr($v, -1));
    return $u === 'g' ? $n * 1073741824 : ($u === 'm' ? $n * 1048576 : ($u === 'k' ? $n * 1024 : $n));
}
function human_size(int $b): string {
    return $b >= 1073741824 ? round($b / 1073741824, 1) . ' ГБ' : ($b >= 1048576 ? round($b / 1048576) . ' МБ' : round($b / 1024) . ' КБ');
}

/** Зберігає завантажений файл з поля $field. Повертає відносне посилання або null. */
function handle_upload(string $field, array &$errors): ?string {
    if (empty($_FILES[$field]) || $_FILES[$field]['error'] === UPLOAD_ERR_NO_FILE) return null;
    $f = $_FILES[$field];
    if ($f['error'] !== UPLOAD_ERR_OK) {
        $errors[] = 'Файл «' . h($f['name']) . '» не завантажився' .
            (in_array($f['error'], [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) ? ': він більший за ліміт хостингу.' : '.');
        return null;
    }
    $ext = strtolower(pathinfo($f['name'], PATHINFO_EXTENSION));
    if (!in_array($ext, ALLOWED_EXT, true)) {
        $errors[] = 'Тип файлу «' . h($f['name']) . '» не підтримується.';
        return null;
    }
    if (!is_dir(UPLOAD_DIR) && !@mkdir(UPLOAD_DIR, 0755, true)) {
        $errors[] = 'Немає папки uploads і її не вдалося створити.';
        return null;
    }
    $base = strtolower(pathinfo($f['name'], PATHINFO_FILENAME));
    $base = preg_replace('/[^a-z0-9_-]+/', '-', $base) ?: 'file';
    $base = trim(substr($base, 0, 40), '-') ?: 'file';
    $name = $base . '-' . bin2hex(random_bytes(3)) . '.' . $ext;
    if (!move_uploaded_file($f['tmp_name'], UPLOAD_DIR . '/' . $name)) {
        $errors[] = 'Не вдалося зберегти «' . h($f['name']) . '». Перевірте права на папку uploads.';
        return null;
    }
    @chmod(UPLOAD_DIR . '/' . $name, 0644);
    return UPLOAD_URL . $name;
}

function clean_url(string $u): string {
    $u = trim($u);
    if ($u === '') return '';
    if (preg_match('~^\s*(javascript|data|vbscript):~i', $u)) return '';
    return mb_substr($u, 0, 2000);
}
function clean_text(string $s, int $max = 300): string {
    return mb_substr(trim(str_replace("\r", '', $s)), 0, $max);
}

$hash   = password_hash_stored();
$action = $_POST['action'] ?? '';
$errors = [];
$notice = '';

// ---------- Перший вхід: створення пароля ----------
if ($hash === null && $action === 'setup') {
    check_csrf();
    $p1 = (string)($_POST['password'] ?? '');
    $p2 = (string)($_POST['password2'] ?? '');
    if (mb_strlen($p1) < 8) $errors[] = 'Пароль має бути щонайменше з 8 символів.';
    elseif ($p1 !== $p2) $errors[] = 'Паролі не збігаються.';
    else {
        $php = "<?php\nreturn " . var_export(password_hash($p1, PASSWORD_DEFAULT), true) . ";\n";
        if (write_atomic(AUTH_FILE, $php)) {
            session_regenerate_id(true);
            $_SESSION['auth'] = true;
            $hash = password_hash_stored();
            $notice = 'Пароль збережено. Тепер ви в адмінці.';
        } else {
            $errors[] = 'Не вдалося записати файл data/auth.php. Дайте папці data права на запис (755 або 775).';
        }
    }
}

// ---------- Вхід / вихід ----------
if ($hash !== null && $action === 'login') {
    check_csrf();
    if (password_verify((string)($_POST['password'] ?? ''), $hash)) {
        session_regenerate_id(true);
        $_SESSION['auth'] = true;
    } else {
        sleep(1);
        $errors[] = 'Неправильний пароль.';
    }
}
if ($action === 'logout') {
    check_csrf();
    $_SESSION = [];
    session_destroy();
    header('Location: ./');
    exit;
}

$authed = $hash !== null && !empty($_SESSION['auth']);

// ---------- Збереження ----------
if ($authed && $action === 'save') {
    check_csrf();
    if (empty($_POST) && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
        $errors[] = 'Файл завеликий для цього хостингу. Залийте його через FTP у папку uploads і вставте посилання.';
    } else {
        $c = load_content();

        // Таймер
        $dl = trim((string)($_POST['deadline'] ?? ''));
        if ($dl !== '') {
            try {
                $d = new DateTime($dl, new DateTimeZone(TZ));
                $c['deadline'] = $d->format(DATE_ATOM);
            } catch (Throwable $e) { $errors[] = 'Неправильна дата таймера.'; }
        }
        $c['timerTitle']     = clean_text((string)($_POST['timerTitle'] ?? ''), 100) ?: 'Запис доступний ще:';
        $c['timerEndedText'] = clean_text((string)($_POST['timerEndedText'] ?? ''), 150) ?: 'Доступ до запису завершено';
        $c['badge']          = clean_text((string)($_POST['badge'] ?? ''), 120);
        $mode = (string)($_POST['onTimerEnd'] ?? 'nothing');
        $c['onTimerEnd']  = in_array($mode, ['nothing', 'redirect', 'hideVideos'], true) ? $mode : 'nothing';
        $c['redirectUrl'] = clean_url((string)($_POST['redirectUrl'] ?? ''));
        if ($c['onTimerEnd'] === 'redirect' && $c['redirectUrl'] === '') {
            $errors[] = 'Для перенаправлення вкажіть адресу сайту.';
        }

        // Блоки
        $blocks = ['badge', 'photo', 'stats', 'intro', 'timer', 'dayButtons', 'days', 'bonuses', 'footer'];
        foreach ($blocks as $b) $c['blocks'][$b] = !empty($_POST['blocks'][$b]);

        // Соцмережі та футер
        foreach (['telegram', 'instagram', 'email'] as $k) $c['socials'][$k] = clean_url((string)($_POST['socials'][$k] ?? ''));
        foreach (['privacy', 'terms'] as $k) {
            $c['footer'][$k] = handle_upload("up_footer_$k", $errors) ?? clean_url((string)($_POST['footer'][$k] ?? ''));
        }

        // Дні
        $days = [];
        foreach (array_values((array)($_POST['days'] ?? [])) as $i => $d) {
            $days[] = [
                'visible'     => !empty($d['visible']),
                'button'      => clean_text((string)($d['button'] ?? ''), 40),
                'title'       => clean_text((string)($d['title'] ?? ''), 200),
                'video'       => handle_upload("up_days_{$i}_video", $errors) ?? clean_url((string)($d['video'] ?? '')),
                'poster'      => handle_upload("up_days_{$i}_poster", $errors) ?? (clean_url((string)($d['poster'] ?? '')) ?: 'assets/video-thumb.jpg'),
                'slides'      => handle_upload("up_days_{$i}_slides", $errors) ?? clean_url((string)($d['slides'] ?? '')),
                'slidesLabel' => clean_text((string)($d['slidesLabel'] ?? ''), 80),
            ];
        }
        $c['days'] = $days;

        // Бонуси
        $bonuses = [];
        $raw = (array)($_POST['bonuses'] ?? []);
        ksort($raw, SORT_NUMERIC);
        foreach ($raw as $key => $b) {
            $key = (int)$key;
            $item = [
                'visible' => !empty($b['visible']),
                'title'   => clean_text((string)($b['title'] ?? ''), 200),
                'url'     => handle_upload("up_bonuses_{$key}_url", $errors) ?? clean_url((string)($b['url'] ?? '')),
            ];
            if ($item['title'] !== '' || $item['url'] !== '') $bonuses[] = $item;
        }
        $c['bonuses'] = $bonuses;

        $json = json_encode($c, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
        if (!write_atomic(CONTENT_FILE, $json . "\n")) {
            $errors[] = 'Не вдалося зберегти data/content.json. Дайте папці data права на запис (755 або 775).';
        } elseif (!$errors) {
            $notice = 'Збережено. Оновіть сайт, щоб побачити зміни.';
        } else {
            $notice = 'Зміни збережено, але є попередження нижче.';
        }
    }
}

$c = load_content();
$deadlineLocal = '';
if (!empty($c['deadline'])) {
    try {
        $deadlineLocal = (new DateTime($c['deadline']))->setTimezone(new DateTimeZone(TZ))->format('Y-m-d\TH:i');
    } catch (Throwable $e) {}
}
$maxUpload = min(ini_bytes((string)ini_get('upload_max_filesize')), ini_bytes((string)ini_get('post_max_size')));
$writable = is_writable(SITE_ROOT . '/data') && (!is_file(CONTENT_FILE) || is_writable(CONTENT_FILE));

$blockNames = [
    'badge'      => 'Червона плашка з датами',
    'photo'      => 'Фото',
    'stats'      => 'Плашки «5 · 3 · 1» на фото',
    'intro'      => 'Текст під фото',
    'timer'      => 'Таймер',
    'dayButtons' => 'Кнопки «День 1 / День 2»',
    'days'       => 'Записи (відео й презентації)',
    'bonuses'    => 'Бонуси',
    'footer'     => 'Футер',
];

function public_href(string $u): string {
    return preg_match('~^(https?:)?//|^mailto:~i', $u) ? $u : '../' . ltrim($u, '/');
}

function file_field(string $label, string $name, string $value, string $upload, string $hint = '', string $accept = ''): string {
    $acc  = $accept ? ' accept="' . h($accept) . '"' : '';
    $link = $value !== '' ? ' <a class="open" href="' . h(public_href($value)) . '" target="_blank" rel="noopener">відкрити ↗</a>' : '';
    return '<label class="field"><span>' . h($label) . $link . '</span>' .
        '<input type="text" name="' . h($name) . '" value="' . h($value) . '" placeholder="https://… або uploads/файл">' .
        '<span class="upload">або завантажте файл: <input type="file" name="' . h($upload) . '"' . $acc . '></span>' .
        ($hint ? '<small>' . h($hint) . '</small>' : '') . '</label>';
}
?><!DOCTYPE html>
<html lang="uk">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Адмінка · Лагодимо блоги</title>
<style>
  :root { --red:#bd2612; --ink:#252522; --muted:#6f6f6e; --line:#dfdfdf; --bg:#f2f2f2; --card:#fff; }
  * { box-sizing: border-box; }
  body { margin:0; font: 15px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color:var(--ink); background:var(--bg); }
  .wrap { max-width: 760px; margin: 0 auto; padding: 24px 16px 120px; }
  h1 { font-size: 24px; margin: 0 0 4px; }
  h2 { font-size: 18px; margin: 0 0 12px; }
  .top { display:flex; align-items:center; justify-content:space-between; gap:12px; margin-bottom: 20px; }
  .top a { color: var(--red); }
  .card { background:var(--card); border-radius:16px; padding:20px; margin-bottom:16px; box-shadow:0 6px 20px -10px rgba(0,0,0,.15); }
  .field { display:block; margin-bottom: 14px; }
  .field > span:first-child { display:block; font-weight:600; margin-bottom:4px; }
  input[type=text], input[type=password], input[type=datetime-local], textarea {
    width:100%; font:inherit; padding:10px 12px; border:1px solid var(--line); border-radius:10px; background:#fff;
  }
  textarea { min-height: 64px; resize: vertical; }
  input:focus, textarea:focus { outline: 2px solid rgba(189,38,18,.35); border-color: var(--red); }
  .upload { display:block; font-size:13px; color:var(--muted); margin-top:6px; }
  .upload input { font-size: 13px; max-width: 100%; }
  small { display:block; color:var(--muted); font-size:13px; margin-top:4px; }
  .open { font-weight: 400; font-size: 13px; color: var(--red); margin-left: 6px; }
  .toggle { display:flex; align-items:center; gap:10px; padding:8px 0; border-bottom:1px solid #f0f0f0; cursor:pointer; }
  .toggle:last-child { border-bottom:0; }
  .toggle input { width:20px; height:20px; accent-color: var(--red); }
  .item { border:1px solid var(--line); border-radius:12px; padding:16px; margin-bottom:12px; background:#fcfcfb; }
  .item-head { display:flex; align-items:center; justify-content:space-between; gap:8px; margin-bottom:10px; flex-wrap: wrap; }
  .item-head strong { font-size: 16px; }
  .actions { display:flex; gap:6px; flex-wrap: wrap; }
  button, .btn { font:inherit; border-radius:999px; padding:8px 14px; border:1px solid var(--line); background:#fff; cursor:pointer; color:var(--ink); }
  button:hover { border-color:#bbb; }
  .primary { background:var(--red); border-color:var(--red); color:#fff; font-weight:600; padding:12px 22px; }
  .primary:hover { background:#a82010; }
  .danger { color: var(--red); }
  .savebar button, .savebar .btn { white-space: nowrap; }
  .btn { text-decoration: none; display: inline-block; }
  @media (max-width: 420px) { .savebar .primary { padding: 10px 16px; } .savebar .wrap { gap: 8px; } }
  .savebar { position:fixed; left:0; right:0; bottom:0; background:rgba(255,255,255,.92); backdrop-filter: blur(8px); border-top:1px solid var(--line); }
  .savebar .wrap { padding: 12px 16px; display:flex; align-items:center; justify-content:space-between; gap:12px; }
  .msg { padding:12px 16px; border-radius:12px; margin-bottom:16px; }
  .ok { background:#e8f5e9; color:#1b5e20; }
  .err { background:#fdecea; color:#8a1c0f; }
  .login { max-width: 380px; margin: 12vh auto; }
  .row2 { display:grid; grid-template-columns: 1fr 1fr; gap: 12px; }
  @media (max-width: 560px) { .row2 { grid-template-columns: 1fr; } }
</style>
</head>
<body>
<?php if (!$authed): ?>
  <div class="wrap login">
    <div class="card">
      <h1>Адмінка</h1>
      <p style="color:var(--muted);margin-top:0">Лагодимо блоги · запис інтенсиву</p>
      <?php foreach ($errors as $e): ?><div class="msg err"><?= $e ?></div><?php endforeach; ?>
      <?php if ($hash === null): ?>
        <p>Це перший вхід. Придумайте пароль для адмінки (щонайменше 8 символів).</p>
        <form method="post">
          <input type="hidden" name="csrf" value="<?= h(csrf()) ?>">
          <input type="hidden" name="action" value="setup">
          <label class="field"><span>Новий пароль</span><input type="password" name="password" autocomplete="new-password" required minlength="8"></label>
          <label class="field"><span>Ще раз</span><input type="password" name="password2" autocomplete="new-password" required minlength="8"></label>
          <button class="primary" type="submit">Зберегти пароль</button>
        </form>
      <?php else: ?>
        <form method="post">
          <input type="hidden" name="csrf" value="<?= h(csrf()) ?>">
          <input type="hidden" name="action" value="login">
          <label class="field"><span>Пароль</span><input type="password" name="password" autocomplete="current-password" required autofocus></label>
          <button class="primary" type="submit">Увійти</button>
        </form>
      <?php endif; ?>
    </div>
  </div>
<?php else: ?>
<form method="post" enctype="multipart/form-data" id="form">
  <input type="hidden" name="csrf" value="<?= h(csrf()) ?>">
  <input type="hidden" name="action" value="save">
  <div class="wrap">
    <div class="top">
      <div><h1>Адмінка</h1><span style="color:var(--muted)">Лагодимо блоги · запис інтенсиву</span></div>
      <a href="../" target="_blank" rel="noopener">Відкрити сайт ↗</a>
    </div>

    <?php if ($notice): ?><div class="msg ok"><?= h($notice) ?></div><?php endif; ?>
    <?php foreach ($errors as $e): ?><div class="msg err"><?= $e ?></div><?php endforeach; ?>
    <?php if (!$writable): ?><div class="msg err">Папка <b>data</b> недоступна для запису, тому зміни не збережуться. Поставте на неї права 755 (або 775) у FTP-клієнті.</div><?php endif; ?>

    <div class="card">
      <h2>Таймер</h2>
      <label class="field"><span>Запис доступний до (київський час)</span>
        <input type="datetime-local" name="deadline" value="<?= h($deadlineLocal) ?>"></label>
      <div class="row2">
        <label class="field"><span>Заголовок таймера</span><input type="text" name="timerTitle" value="<?= h($c['timerTitle'] ?? 'Запис доступний ще:') ?>"></label>
        <label class="field"><span>Текст, коли час вийшов</span><input type="text" name="timerEndedText" value="<?= h($c['timerEndedText'] ?? 'Доступ до запису завершено') ?>"></label>
      </div>
      <?php $mode = $c['onTimerEnd'] ?? 'nothing'; ?>
      <div class="field"><span style="display:block;font-weight:600;margin-bottom:4px">Коли час вийде</span>
        <label class="toggle"><input type="radio" name="onTimerEnd" value="nothing" <?= $mode === 'nothing' ? 'checked' : '' ?>> Нічого не робити, лише показати текст</label>
        <label class="toggle"><input type="radio" name="onTimerEnd" value="hideVideos" <?= $mode === 'hideVideos' ? 'checked' : '' ?>> Сховати записи (відео, презентації й кнопки «День 1 / День 2»)</label>
        <label class="toggle"><input type="radio" name="onTimerEnd" value="redirect" <?= $mode === 'redirect' ? 'checked' : '' ?>> Перенаправити на інший сайт</label>
        <input type="text" name="redirectUrl" value="<?= h($c['redirectUrl'] ?? '') ?>" placeholder="https://…" style="margin-top:6px">
        <small>Адреса для перенаправлення. Спрацює одразу після нуля на таймері, а також для всіх, хто відкриє сторінку пізніше.</small>
      </div>
      <label class="field"><span>Червона плашка</span><input type="text" name="badge" value="<?= h($c['badge'] ?? '') ?>"></label>
    </div>

    <div class="card">
      <h2>Показувати блоки</h2>
      <?php foreach ($blockNames as $k => $label): ?>
        <label class="toggle"><input type="checkbox" name="blocks[<?= h($k) ?>]" value="1" <?= ($c['blocks'][$k] ?? true) ? 'checked' : '' ?>> <?= h($label) ?></label>
      <?php endforeach; ?>
    </div>

    <div class="card">
      <h2>Записи</h2>
      <small style="margin:-6px 0 14px">Відео: завантажте файл MP4 або вставте посилання на файл, YouTube чи Vimeo.
        Ліміт завантаження на вашому хостингу — <?= h(human_size($maxUpload)) ?>. Більші файли залийте через FTP у папку <b>uploads</b> і впишіть <code>uploads/назва-файлу.mp4</code>.</small>
      <?php foreach (($c['days'] ?? []) as $i => $d): ?>
        <div class="item">
          <div class="item-head"><strong>День <?= $i + 1 ?></strong>
            <label class="toggle" style="border:0;padding:0"><input type="checkbox" name="days[<?= $i ?>][visible]" value="1" <?= !empty($d['visible']) ? 'checked' : '' ?>> показувати</label></div>
          <div class="row2">
            <label class="field"><span>Кнопка</span><input type="text" name="days[<?= $i ?>][button]" value="<?= h($d['button'] ?? '') ?>"></label>
            <label class="field"><span>Підпис презентації</span><input type="text" name="days[<?= $i ?>][slidesLabel]" value="<?= h($d['slidesLabel'] ?? '') ?>"></label>
          </div>
          <label class="field"><span>Заголовок (Enter — новий рядок)</span><textarea name="days[<?= $i ?>][title]"><?= h($d['title'] ?? '') ?></textarea></label>
          <?= file_field('Відео', "days[$i][video]", (string)($d['video'] ?? ''), "up_days_{$i}_video", '', 'video/*') ?>
          <?= file_field('Обкладинка відео', "days[$i][poster]", (string)($d['poster'] ?? ''), "up_days_{$i}_poster", 'Картинка 16:9, яку видно до запуску відео.', 'image/*') ?>
          <?= file_field('Презентація', "days[$i][slides]", (string)($d['slides'] ?? ''), "up_days_{$i}_slides", 'PDF, посилання на Google Slides, Canva тощо.') ?>
        </div>
      <?php endforeach; ?>
    </div>

    <div class="card">
      <h2>Бонуси</h2>
      <div id="bonuses">
        <?php $bs = $c['bonuses'] ?? []; if (!$bs) $bs = [['visible' => true, 'title' => '', 'url' => '']]; ?>
        <?php foreach ($bs as $i => $b): ?>
          <div class="item bonus-item">
            <div class="item-head"><strong class="bonus-num">Бонус <?= $i + 1 ?></strong>
              <div class="actions">
                <label class="toggle" style="border:0;padding:0 6px 0 0"><input type="checkbox" data-name="visible" name="bonuses[<?= $i ?>][visible]" value="1" <?= !empty($b['visible']) ? 'checked' : '' ?>> показувати</label>
                <button type="button" data-act="up" title="Вище">↑</button>
                <button type="button" data-act="down" title="Нижче">↓</button>
                <button type="button" data-act="dup">Дублювати</button>
                <button type="button" data-act="del" class="danger">Видалити</button>
              </div>
            </div>
            <label class="field"><span>Назва</span><input type="text" data-name="title" name="bonuses[<?= $i ?>][title]" value="<?= h($b['title'] ?? '') ?>"></label>
            <label class="field"><span>Файл або посилання<?php if (!empty($b['url'])): ?> <a class="open" href="<?= h(public_href($b['url'])) ?>" target="_blank" rel="noopener">відкрити ↗</a><?php endif; ?></span>
              <input type="text" data-name="url" name="bonuses[<?= $i ?>][url]" value="<?= h($b['url'] ?? '') ?>" placeholder="https://… або uploads/файл">
              <span class="upload">або завантажте файл: <input type="file" data-upload-bonus name="up_bonuses_<?= $i ?>_url"></span></label>
          </div>
        <?php endforeach; ?>
      </div>
      <button type="button" id="addBonus">+ Додати бонус</button>
    </div>

    <div class="card">
      <h2>Соцмережі та документи</h2>
      <div class="row2">
        <label class="field"><span>Telegram</span><input type="text" name="socials[telegram]" value="<?= h($c['socials']['telegram'] ?? '') ?>" placeholder="https://t.me/…"></label>
        <label class="field"><span>Instagram</span><input type="text" name="socials[instagram]" value="<?= h($c['socials']['instagram'] ?? '') ?>" placeholder="https://instagram.com/…"></label>
      </div>
      <label class="field"><span>Email</span><input type="text" name="socials[email]" value="<?= h($c['socials']['email'] ?? '') ?>" placeholder="hello@…"></label>
      <small style="margin:-8px 0 14px">Порожнє поле — іконку не видно.</small>
      <?= file_field('Політика конфіденційності', 'footer[privacy]', (string)($c['footer']['privacy'] ?? ''), 'up_footer_privacy') ?>
      <?= file_field('Умови', 'footer[terms]', (string)($c['footer']['terms'] ?? ''), 'up_footer_terms') ?>
    </div>
  </div>

  <div class="savebar"><div class="wrap">
    <button class="primary" type="submit">Зберегти зміни</button>
    <button type="submit" form="logout">Вийти</button>
  </div></div>
</form>
<form method="post" id="logout"><input type="hidden" name="csrf" value="<?= h(csrf()) ?>"><input type="hidden" name="action" value="logout"></form>

<script>
(function () {
  var list = document.getElementById('bonuses');
  function renumber() {
    Array.prototype.forEach.call(list.querySelectorAll('.bonus-item'), function (item, i) {
      item.querySelector('.bonus-num').textContent = 'Бонус ' + (i + 1);
      item.querySelectorAll('[data-name]').forEach(function (el) {
        el.name = 'bonuses[' + i + '][' + el.getAttribute('data-name') + ']';
      });
      var f = item.querySelector('[data-upload-bonus]');
      if (f) f.name = 'up_bonuses_' + i + '_url';
    });
  }
  list.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-act]');
    if (!b) return;
    var item = b.closest('.bonus-item');
    var act = b.getAttribute('data-act');
    if (act === 'dup') {
      var copy = item.cloneNode(true);
      var f = copy.querySelector('input[type=file]'); if (f) f.value = '';
      var open = copy.querySelector('.open'); if (open) open.remove();
      item.after(copy);
    } else if (act === 'del') {
      if (list.querySelectorAll('.bonus-item').length === 1) {
        item.querySelectorAll('input[type=text]').forEach(function (i) { i.value = ''; });
      } else if (confirm('Видалити цей бонус?')) item.remove();
    } else if (act === 'up' && item.previousElementSibling) {
      item.parentNode.insertBefore(item, item.previousElementSibling);
    } else if (act === 'down' && item.nextElementSibling) {
      item.parentNode.insertBefore(item.nextElementSibling, item);
    }
    renumber();
  });
  document.getElementById('addBonus').addEventListener('click', function () {
    var items = list.querySelectorAll('.bonus-item');
    var copy = items[items.length - 1].cloneNode(true);
    copy.querySelectorAll('input[type=text], input[type=file]').forEach(function (i) { i.value = ''; });
    var cb = copy.querySelector('[data-name=visible]'); if (cb) cb.checked = true;
    var open = copy.querySelector('.open'); if (open) open.remove();
    list.appendChild(copy);
    renumber();
  });
  // Попередження, якщо файл більший за ліміт хостингу
  var max = <?= (int)$maxUpload ?>;
  document.getElementById('form').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    if (f && max && f.size > max) {
      alert('Файл «' + f.name + '» більший за ліміт хостингу (<?= h(human_size($maxUpload)) ?>). Залийте його через FTP у папку uploads і впишіть шлях у поле.');
      e.target.value = '';
    }
  });
  var dirty = false;
  document.getElementById('form').addEventListener('input', function () { dirty = true; });
  document.getElementById('form').addEventListener('submit', function () { dirty = false; });
  window.addEventListener('beforeunload', function (e) { if (dirty) { e.preventDefault(); e.returnValue = ''; } });
})();
</script>
<?php endif; ?>
</body>
</html>
