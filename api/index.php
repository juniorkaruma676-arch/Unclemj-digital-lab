<?php
declare(strict_types=1);

/*
 * UNCLE MJ DIGITAL LAB — PHP 8 / MySQL API for Freehostia Chocolate.
 * All API URLs (/api/...) are routed here by the root .htaccess file.
 * Credentials are loaded from the private root config.php.
 */
header('X-Content-Type-Options: nosniff');
header('Cache-Control: no-store');
header('Referrer-Policy: strict-origin-when-cross-origin');

$configFile = dirname(__DIR__) . '/config.php';
if (!is_file($configFile)) {
    http_response_code(503);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode(['ok'=>false,'error'=>'Website setup is incomplete. Create config.php from config.sample.php and enter the MySQL credentials from Freehostia.','code'=>'CONFIG_MISSING']);
    exit;
}
$config = require $configFile;
if (!is_array($config)) {
    http_response_code(500);
    exit('Invalid configuration.');
}

function cfg(string $key, string $default=''): string {
    global $config;
    return (string)($config[$key] ?? $default);
}
function db(): PDO {
    static $pdo = null;
    if ($pdo instanceof PDO) return $pdo;
    $dsn = 'mysql:host='.cfg('db_host','localhost').';dbname='.cfg('db_name').';charset=utf8mb4';
    $pdo = new PDO($dsn, cfg('db_user'), cfg('db_pass'), [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::ATTR_EMULATE_PREPARES => false,
    ]);
    return $pdo;
}
function out(array $data, int $status=200) {
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_SLASHES|JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function fail(string $message, int $status=400, string $code='REQUEST_FAILED') {
    out(['ok'=>false,'error'=>$message,'code'=>$code],$status);
}
function body(): array {
    $raw=file_get_contents('php://input');
    if(strlen($raw)>32768) fail('Request body is too large.',413,'BODY_TOO_LARGE');
    if($raw==='') return [];
    $data=json_decode($raw,true);
    if(!is_array($data)) fail('Request body must be valid JSON.',400,'INVALID_JSON');
    return $data;
}
function ulen(string $value): int {
    return function_exists('mb_strlen') ? mb_strlen($value,'UTF-8') : strlen($value);
}
function clean($value, int $max=500): string {
    $s=(string)($value ?? '');
    $s=preg_replace('/[\x00-\x1F\x7F]/u',' ',$s) ?? '';
    return function_exists('mb_substr') ? mb_substr(trim($s),0,$max,'UTF-8') : substr(trim($s),0,$max);
}
function money($value): float { return round((float)$value+1e-10,2); }
function assert_origin(): void {
    if(!empty($_SERVER['HTTP_ORIGIN'])) {
        $origin=parse_url($_SERVER['HTTP_ORIGIN']);
        $host=strtolower($_SERVER['HTTP_HOST'] ?? '');
        if(!$origin || strtolower((string)($origin['host'] ?? ''))!==preg_replace('/:\d+$/','',$host)) {
            fail('Cross-origin request rejected.',403,'ORIGIN_REJECTED');
        }
    }
}
function cookie_secure(): bool {
    return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS']!=='off') || (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')==='https');
}
function cookie_set(string $name,string $value,int $maxAge,string $path='/'): void {
    setcookie($name,$value,[
        'expires'=>time()+$maxAge,'path'=>$path,'secure'=>cookie_secure(),
        'httponly'=>true,'samesite'=>'Lax'
    ]);
}
function cookie_clear(string $name,string $path='/'): void {
    setcookie($name,'',['expires'=>time()-3600,'path'=>$path,'secure'=>cookie_secure(),'httponly'=>true,'samesite'=>'Lax']);
}
function session_token(): string { return (string)($_COOKIE['umj_session'] ?? ''); }
function current_user(): ?array {
    $token=session_token();
    if($token==='') return null;
    $q=db()->prepare("SELECT u.id,u.email,u.username,u.role,s.expires_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>UTC_TIMESTAMP() LIMIT 1");
    $q->execute([hash('sha256',$token)]);
    $user=$q->fetch();
    return $user ?: null;
}
function create_session(int $userId): string {
    $token=bin2hex(random_bytes(32));
    $q=db()->prepare("INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 DAY))");
    $q->execute([hash('sha256',$token),$userId]);
    cookie_set('umj_session',$token,30*86400);
    return $token;
}
function user_required(): array {
    $u=current_user();
    if(!$u) fail('Sign in to continue.',401,'AUTH_REQUIRED');
    return $u;
}
function admin_required(): array {
    $u=current_user();
    if(!$u || $u['role']!=='admin') fail('Administrator access is required.',403,'ADMIN_REQUIRED');
    return $u;
}
function audit(string $actor,string $action,string $type,string $id,array $details=[]): void {
    $q=db()->prepare("INSERT INTO audit_log(actor,action,entity_type,entity_id,details_json) VALUES(?,?,?,?,?)");
    $q->execute([$actor,$action,$type,$id,json_encode($details)]);
}
function fetch_http(string $url,string $method='GET',?string $body=null,array $headers=[]): array {
    if(function_exists('curl_init')) {
        $ch=curl_init($url);
        curl_setopt_array($ch,[CURLOPT_RETURNTRANSFER=>true,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_TIMEOUT=>18,CURLOPT_CUSTOMREQUEST=>$method,CURLOPT_HTTPHEADER=>$headers]);
        if($body!==null) curl_setopt($ch,CURLOPT_POSTFIELDS,$body);
        $response=curl_exec($ch); $status=(int)curl_getinfo($ch,CURLINFO_HTTP_CODE); $error=curl_error($ch); curl_close($ch);
        if($response===false) throw new RuntimeException('Network request failed: '.$error);
        return ['status'=>$status,'body'=>(string)$response];
    }
    $opts=['http'=>['method'=>$method,'header'=>implode("\r\n",$headers),'timeout'=>18,'ignore_errors'=>true]];
    if($body!==null) $opts['http']['content']=$body;
    $ctx=stream_context_create($opts); $response=@file_get_contents($url,false,$ctx);
    $status=0;
    foreach(($http_response_header ?? []) as $h) if(preg_match('#^HTTP/\S+\s+(\d+)#',$h,$m)) $status=(int)$m[1];
    if($response===false) throw new RuntimeException('Network request failed.');
    return ['status'=>$status,'body'=>(string)$response];
}
function random_hex(int $bytes=24): string { return bin2hex(random_bytes($bytes)); }
function parse_form(string $raw): array { parse_str($raw,$v); return is_array($v)?$v:[]; }
function form_hash(array $values,string $key): string {
    $raw='';
    foreach($values as $k=>$v) if(strtolower((string)$k)!=='hash' && !is_array($v)) $raw.=(string)$v;
    return strtoupper(hash('sha512',$raw.$key));
}
function valid_form_hash(array $values,string $key): bool {
    $received=(string)($values['hash'] ?? $values['Hash'] ?? '');
    return $received!=='' && hash_equals(form_hash($values,$key),strtoupper($received));
}
function paynow_host_ok(string $url): bool {
    $p=parse_url($url);
    if(!$p || !in_array(strtolower($p['scheme'] ?? ''),['https','http'],true)) return false;
    $host=strtolower((string)($p['host'] ?? ''));
    return (bool)preg_match('/(^|\.)paynow\.co\.zw$/',$host) && (($p['scheme']==='https') || (($p['port'] ?? 0)==7106));
}
function json_items(array $row): array {
    $row['items']=json_decode((string)($row['items_json'] ?? '[]'),true) ?: [];
    return $row;
}
function default_content(): array {
    return [
      'faq'=>json_encode([
        ['q'=>'How does the 50% deposit work?','a'=>'Project services begin after a 50% deposit. The remaining balance is due when the project is ready for final review. Fixed-price instant services are paid in full upfront.'],
        ['q'=>'Which payment methods are currently available?','a'=>'Paynow online checkout remains unavailable until merchant credentials are configured and tested. Contact our team for verified alternative payment instructions. Never send passwords, card numbers or wallet seed phrases in chat.'],
        ['q'=>'How do I track my project?','a'=>'Use your UMJ order reference on the public order tracker to see your latest milestone and outstanding amount.'],
        ['q'=>'How do virtual-number requests work?','a'=>'Requests are subject to supplier availability, platform restrictions and lawful-use checks. The final price and supported use are confirmed before payment.']
      ],JSON_UNESCAPED_SLASHES),
      'terms'=>'Services are supplied according to a written scope, quote, agreed milestones and confirmed availability. Delivery estimates are not guaranteed until confirmed in writing. Additional work outside the agreed scope may require a revised quote.',
      'privacy'=>'Contact and order details are used to process requests, provide support and maintain project records. Do not submit sensitive payment credentials in notes or chat.',
      'refund'=>'Project services generally require a 50% deposit before work begins and a 50% balance on final review. Fixed-price instant services are paid in full upfront. Refund eligibility depends on work completed, third-party costs and the agreed scope.',
      'acceptableUse'=>'Virtual numbers and automation services must be used lawfully and in compliance with platform terms. Fraud, impersonation, spam, harassment and evasion of security controls are prohibited.'
    ];
}
function get_content(): array {
    $content=default_content();
    foreach(db()->query("SELECT content_key,body FROM site_content") as $row) $content[$row['content_key']]=$row['body'];
    return $content;
}
function google_callback_url(): string { return rtrim(cfg('site_url','https://unclemjlabs.com'),'/').'/api/auth/google/callback'; }
function start_google() {
    $client=cfg('google_client_id'); $secret=cfg('google_client_secret');
    if(!$client || !$secret) fail('Google sign-in is not configured. Add GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in config.php.',503,'GOOGLE_NOT_CONFIGURED');
    $state=random_hex(24);
    cookie_set('umj_oauth_state',$state,600,'/api/auth/google');
    $next=(string)($_GET['next'] ?? '/');
    if(!str_starts_with($next,'/') || str_starts_with($next,'//')) $next='/';
    cookie_set('umj_oauth_next',$next,600,'/api/auth/google');
    $q=http_build_query(['client_id'=>$client,'redirect_uri'=>google_callback_url(),'response_type'=>'code','scope'=>'openid email profile','state'=>$state,'prompt'=>'select_account']);
    header('Location: https://accounts.google.com/o/oauth2/v2/auth?'.$q,true,302); exit;
}
function finish_google() {
    $code=(string)($_GET['code'] ?? ''); $state=(string)($_GET['state'] ?? '');
    $expected=(string)($_COOKIE['umj_oauth_state'] ?? '');
    if(!$code || !$state || !$expected || !hash_equals($expected,$state)) fail('Google sign-in could not be verified. Try again.',400,'OAUTH_STATE_INVALID');
    $client=cfg('google_client_id'); $secret=cfg('google_client_secret');
    if(!$client || !$secret) fail('Google sign-in is not configured.',503,'GOOGLE_NOT_CONFIGURED');
    $token=fetch_http('https://oauth2.googleapis.com/token','POST',http_build_query(['code'=>$code,'client_id'=>$client,'client_secret'=>$secret,'redirect_uri'=>google_callback_url(),'grant_type'=>'authorization_code']),['Content-Type: application/x-www-form-urlencoded']);
    $tokens=json_decode($token['body'],true);
    if($token['status']<200 || $token['status']>=300 || empty($tokens['access_token'])) fail('Google sign-in failed. Retry.',401,'OAUTH_TOKEN_FAILED');
    $profileResponse=fetch_http('https://openidconnect.googleapis.com/v1/userinfo','GET',null,['Authorization: Bearer '.$tokens['access_token']]);
    $profile=json_decode($profileResponse['body'],true);
    if($profileResponse['status']!==200 || empty($profile['email']) || empty($profile['sub']) || empty($profile['email_verified'])) fail('Google did not return a verified email address.',401,'OAUTH_PROFILE_FAILED');
    $email=strtolower((string)$profile['email']);
    $role=($email===strtolower(cfg('admin_email','lilmjk0fficial@gmail.com'))) ? 'admin' : 'client';
    $q=db()->prepare("INSERT INTO users(email,google_id,role) VALUES(?,?,?) ON DUPLICATE KEY UPDATE google_id=VALUES(google_id),role=IF(VALUES(role)='admin','admin',role),updated_at=CURRENT_TIMESTAMP");
    $q->execute([$email,(string)$profile['sub'],$role]);
    $q=db()->prepare("SELECT id,username,role FROM users WHERE email=?"); $q->execute([$email]); $u=$q->fetch();
    db()->prepare("DELETE FROM sessions WHERE user_id=?")->execute([$u['id']]);
    create_session((int)$u['id']);
    cookie_clear('umj_oauth_state','/api/auth/google'); cookie_clear('umj_oauth_next','/api/auth/google');
    $next=(string)($_COOKIE['umj_oauth_next'] ?? '/');
    if($u['username']) $next=($u['role']==='admin')?'/admin.html':'/';
    else $next='/?complete-profile=1';
    header('Location: '.rtrim(cfg('site_url','https://unclemjlabs.com'),'/').$next,true,302); exit;
}
function paynow_signed(array $fields): string { return form_hash($fields,cfg('paynow_integration_key')); }

$path=parse_url($_SERVER['REQUEST_URI'] ?? '/api/health',PHP_URL_PATH) ?: '/api/health';
$route=trim(preg_replace('#^/api/?#','',$path),'/');
$method=strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
try {
    // Ensure the PHP controller itself is never cached.
    if($route==='health' && $method==='GET') {
        $dbOk=false; try { db()->query('SELECT 1'); $dbOk=true; } catch(Throwable $e) {}
        out(['ok'=>$dbOk,'service'=>'UNCLE MJ DIGITAL LAB','checks'=>[
          'database'=>$dbOk?'operational':'not_configured',
          'googleOAuth'=>(cfg('google_client_id') && cfg('google_client_secret'))?'configured':'awaiting_credentials',
          'paynow'=>(cfg('paynow_integration_id') && cfg('paynow_integration_key'))?'configured':'awaiting_credentials',
          'businessAssistant'=>cfg('gemini_api_key')?'configured':'awaiting_credentials'
        ]],$dbOk?200:503);
    }

    if($route==='catalog' && $method==='GET') {
        $rows=db()->query("SELECT id,name,category,price,turnaround,upfront,active FROM services WHERE active=1 ORDER BY name")->fetchAll();
        out(['ok'=>true,'services'=>$rows]);
    }

    if($route==='content' && $method==='GET') out(['ok'=>true,'content'=>get_content()]);

    if($route==='public-config' && $method==='GET') {
        out(['ok'=>true,'siteUrl'=>cfg('site_url','https://unclemjlabs.com'),'heroVideoUrl'=>'','googleOAuthConfigured'=>(bool)(cfg('google_client_id')&&cfg('google_client_secret')),'paynowConfigured'=>(bool)(cfg('paynow_integration_id')&&cfg('paynow_integration_key')),'assistantConfigured'=>(bool)cfg('gemini_api_key')]);
    }

    if($route==='auth/google/start' && $method==='GET') start_google();
    if($route==='auth/google/callback' && $method==='GET') finish_google();

    if($route==='auth/me' && $method==='GET') {
        $u=current_user(); if(!$u) fail('You are not signed in.',401,'AUTH_REQUIRED');
        out(['ok'=>true,'user'=>['id'=>$u['id'],'email'=>$u['email'],'username'=>$u['username'],'role'=>$u['role'],'profileComplete'=>(bool)$u['username']]]);
    }
    if($route==='auth/logout' && $method==='POST') {
        assert_origin(); $token=session_token();
        if($token) db()->prepare("DELETE FROM sessions WHERE token_hash=?")->execute([hash('sha256',$token)]);
        cookie_clear('umj_session'); out(['ok'=>true]);
    }
    if($route==='auth/login' && $method==='POST') {
        assert_origin(); $in=body(); $username=clean($in['username']??'',32); $password=(string)($in['password']??'');
        if(!$username || !$password || strlen($password)>128) fail('Enter your username and password.',422,'VALIDATION_ERROR');
        $q=db()->prepare("SELECT id,email,username,password_hash,role FROM users WHERE username=? LIMIT 1"); $q->execute([$username]); $u=$q->fetch();
        if(!$u || !$u['password_hash'] || !password_verify($password,$u['password_hash'])) fail('The username or password is incorrect.',401,'LOGIN_FAILED');
        create_session((int)$u['id']); out(['ok'=>true,'user'=>['username'=>$u['username'],'email'=>$u['email'],'role'=>$u['role']]]);
    }
    if($route==='auth/complete' && $method==='POST') {
        assert_origin(); $u=user_required(); $in=body(); $username=clean($in['username']??'',32); $password=(string)($in['password']??'');
        if(!preg_match('/^[a-zA-Z0-9_.-]{3,24}$/',$username)) fail('Username must be 3–24 characters using letters, numbers, dots, underscores or hyphens.',422,'INVALID_USERNAME');
        if(strlen($password)<10 || strlen($password)>128) fail('Password must be at least 10 characters.',422,'INVALID_PASSWORD');
        if($u['username']) fail('Your profile is already set up.',409,'PROFILE_ALREADY_COMPLETE');
        try { $q=db()->prepare("UPDATE users SET username=?,password_hash=? WHERE id=?"); $q->execute([$username,password_hash($password,PASSWORD_DEFAULT),$u['id']]); }
        catch(Throwable $e) { fail('That username is already taken. Choose another one.',409,'USERNAME_TAKEN'); }
        out(['ok'=>true,'username'=>$username,'role'=>$u['role']]);
    }

    if($route==='inquiries' && $method==='POST') {
        assert_origin(); $in=body(); $name=clean($in['name']??'',100); $contact=clean($in['contact']??'',120); $message=clean($in['message']??'',3000);
        if(ulen($name)<2 || ulen($contact)<5 || ulen($message)<4) fail('Please complete your name, contact details and inquiry.',422,'VALIDATION_ERROR');
        db()->prepare("INSERT INTO inquiries(customer_name,customer_contact,message) VALUES(?,?,?)")->execute([$name,$contact,$message]);
        out(['ok'=>true,'message'=>'Your inquiry has been received. Our team will contact you.'],201);
    }

    if($route==='orders' && $method==='GET') {
        $u=user_required(); $q=db()->prepare("SELECT * FROM orders WHERE user_id=? OR customer_email=? ORDER BY created_at DESC LIMIT 100"); $q->execute([$u['id'],$u['email']]);
        $orders=array_map('json_items',$q->fetchAll()); out(['ok'=>true,'orders'=>$orders]);
    }
    if($route==='orders' && $method==='POST') {
        assert_origin(); $in=body(); $name=clean($in['customerName']??'',100); $contact=clean($in['customerContact']??'',120); $email=strtolower(clean($in['customerEmail']??'',190)); $notes=clean($in['notes']??'',3000);
        if(ulen($name)<2 || ulen($contact)<5) fail('Enter your name and a valid contact number or email.',422,'VALIDATION_ERROR');
        if($email && !filter_var($email,FILTER_VALIDATE_EMAIL)) fail('Enter a valid email address.',422,'VALIDATION_ERROR');
        if(!is_array($in['items']??null) || count($in['items'])<1 || count($in['items'])>20) fail('Your order must contain between 1 and 20 service items.',422,'VALIDATION_ERROR');
        $catalog=db()->query("SELECT id,name,category,price,turnaround,upfront,active FROM services WHERE active=1")->fetchAll(); $map=[]; foreach($catalog as $s) $map[$s['id']]=$s;
        $selected=[]; foreach($in['items'] as $item) {
            $id=clean($item['id']??'',80); $qty=max(1,min(5,(int)($item['quantity']??1)));
            if(!isset($map[$id])) fail('One of the selected services is no longer available. Refresh and try again.',409,'CATALOG_CHANGED');
            $s=$map[$id]; $selected[]=['id'=>$s['id'],'name'=>$s['name'],'category'=>$s['category'],'unitPrice'=>(float)$s['price'],'quantity'=>$qty,'upfront'=>(int)$s['upfront']===1,'turnaround'=>$s['turnaround']];
        }
        $subtotal=money(array_sum(array_map(fn($i)=>$i['unitPrice']*$i['quantity'],$selected)));
        $count=array_sum(array_column($selected,'quantity')); $bundleRate=$count>=3?.15:($count===2?.10:0);
        $promoRate=(strtoupper(clean($in['promoCode']??'',20))==='UMJ10')?.10:0;
        $afterBundle=money($subtotal*(1-$bundleRate)); $total=money($afterBundle*(1-$promoRate));
        $rawDue=0; foreach($selected as $i) $rawDue+=$i['unitPrice']*$i['quantity']*($i['upfront']?1:.5);
        $due=$subtotal?money($rawDue*($total/$subtotal)):0; $balance=money($total-$due);
        $mode=$balance>0?'50% deposit + 50% on delivery':'100% upfront'; $user=current_user();
        $pdo=db(); $code='';
        for($n=0;$n<8;$n++){ $candidate='UMJ-2026-'.random_int(1000,9999); try{
            $q=$pdo->prepare("INSERT INTO orders(order_code,user_id,customer_name,customer_contact,customer_email,notes,items_json,currency,total_amount,due_now,balance_due,payment_mode,milestone_status,payment_status) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
            $q->execute([$candidate,$user['id']??null,$name,$contact,$email?:null,$notes,json_encode($selected),'USD',$total,$due,$balance,$mode,$balance>0?'Pending Deposit':'Awaiting Full Payment','unpaid']); $code=$candidate; break;
        }catch(PDOException $e){ if($n===7) throw $e; } }
        audit($user['email']??$contact,'order_created','order',$code,['total'=>$total,'dueNow'=>$due,'balance'=>$balance,'items'=>count($selected)]);
        out(['ok'=>true,'order'=>['orderCode'=>$code,'currency'=>'USD','items'=>$selected,'subtotal'=>$subtotal,'bundleDiscount'=>money($subtotal-$afterBundle),'promoDiscount'=>money($afterBundle-$total),'total'=>$total,'dueNow'=>$due,'balance'=>$balance,'paymentMode'=>$mode,'milestoneStatus'=>$balance>0?'Pending Deposit':'Awaiting Full Payment','paymentStatus'=>'unpaid','createdAt'=>gmdate('c')]],201);
    }

    if(preg_match('#^orders/([A-Z0-9-]+)$#i',$route,$m) && $method==='GET') {
        $code=strtoupper($m[1]); if(!preg_match('/^UMJ-20\d{2}-\d{4}$/',$code)) fail('Enter a valid order reference.',422,'INVALID_ORDER_CODE');
        $q=db()->prepare("SELECT order_code,items_json,currency,total_amount,due_now,balance_due,milestone_status,payment_status,start_date,completion_date,duration,created_at,updated_at FROM orders WHERE order_code=?"); $q->execute([$code]); $o=$q->fetch();
        if(!$o) fail('No order was found with that reference.',404,'ORDER_NOT_FOUND'); out(['ok'=>true,'order'=>json_items($o)]);
    }

    if($route==='admin/metrics' && $method==='GET') {
        admin_required(); $pdo=db();
        $scalar=fn($sql)=>(float)$pdo->query($sql)->fetchColumn();
        $ads=$pdo->query("SELECT COALESCE(SUM(impressions),0) i,COALESCE(SUM(clicks),0) c FROM ads")->fetch();
        out(['ok'=>true,'kpis'=>[
          'revenueCollected'=>$scalar("SELECT COALESCE(SUM(CASE WHEN payment_status IN ('deposit_paid','paid') THEN total_amount-balance_due ELSE 0 END),0) FROM orders"),
          'depositsPending'=>$scalar("SELECT COALESCE(SUM(due_now),0) FROM orders WHERE payment_status='unpaid'"),
          'finalBalancesPending'=>$scalar("SELECT COALESCE(SUM(balance_due),0) FROM orders WHERE payment_status='deposit_paid'"),
          'activeProjects'=>$scalar("SELECT COUNT(*) FROM orders WHERE milestone_status IN ('50% Deposit Paid','In Progress','Ready for Review')"),
          'newOrders'=>$scalar("SELECT COUNT(*) FROM orders WHERE created_at>=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 7 DAY)"),
          'registeredClients'=>$scalar("SELECT COUNT(*) FROM users"),'inquiries'=>$scalar("SELECT COUNT(*) FROM inquiries"),
          'adImpressions'=>(int)$ads['i'],'adClicks'=>(int)$ads['c']
        ]]);
    }
    if($route==='admin/orders' && $method==='GET') {
        admin_required(); $rows=db()->query("SELECT * FROM orders ORDER BY created_at DESC LIMIT 300")->fetchAll(); out(['ok'=>true,'orders'=>array_map('json_items',$rows)]);
    }
    if($route==='admin/orders' && $method==='PATCH') {
        assert_origin(); $admin=admin_required(); $in=body(); $code=strtoupper(clean($in['orderCode']??'',30)); $status=clean($in['status']??'',40);
        $statuses=['Pending Deposit','50% Deposit Paid','In Progress','Ready for Review','Balance Paid (100%)','Delivered','Awaiting Info','Declined'];
        if(!preg_match('/^UMJ-20\d{2}-\d{4}$/',$code)||!in_array($status,$statuses,true)) fail('Invalid order reference or milestone status.',422,'VALIDATION_ERROR');
        $q=db()->prepare("SELECT order_code FROM orders WHERE order_code=?"); $q->execute([$code]); if(!$q->fetch()) fail('Order not found.',404,'ORDER_NOT_FOUND');
        $start=clean($in['startDate']??'',20)?:null; $complete=clean($in['completionDate']??'',20)?:null; $duration=clean($in['duration']??'',80)?:null;
        if(($start && !preg_match('/^\d{4}-\d{2}-\d{2}$/',$start))||($complete && !preg_match('/^\d{4}-\d{2}-\d{2}$/',$complete))) fail('Dates must use YYYY-MM-DD.',422,'INVALID_DATE');
        $dueSql=''; if($status==='50% Deposit Paid') $dueSql=",due_now=0,payment_status='deposit_paid'";
        if(in_array($status,['Balance Paid (100%)','Delivered'],true)) $dueSql=",due_now=0,balance_due=0,payment_status='paid'";
        $q=db()->prepare("UPDATE orders SET milestone_status=?,start_date=COALESCE(?,start_date),completion_date=COALESCE(?,completion_date),duration=COALESCE(?,duration)".$dueSql." WHERE order_code=?");
        $q->execute([$status,$start,$complete,$duration,$code]); audit($admin['email'],'milestone_updated','order',$code,['status'=>$status,'start'=>$start,'complete'=>$complete,'duration'=>$duration]);
        out(['ok'=>true,'orderCode'=>$code,'status'=>$status]);
    }

    if($route==='admin/catalog' && $method==='GET') {
        admin_required(); $rows=db()->query("SELECT id,name,category,price,turnaround,upfront,active FROM services ORDER BY category,name")->fetchAll(); out(['ok'=>true,'services'=>$rows]);
    }
    if($route==='admin/catalog' && $method==='PUT') {
        assert_origin(); $admin=admin_required(); $in=body(); $id=clean($in['id']??'',80); $name=clean($in['name']??'',120); $cat=clean($in['category']??'',80); $price=(float)($in['price']??-1); $turn=clean($in['turnaround']??'',80); $up=!empty($in['upfront'])?1:0; $active=isset($in['active'])&&!$in['active']?0:1;
        if(!preg_match('/^[a-z0-9-]{2,80}$/',$id)||ulen($name)<2||ulen($cat)<2||$price<0||$price>100000) fail('Provide a valid service ID, name, category and price.',422,'VALIDATION_ERROR');
        $payload=['id'=>$id,'name'=>$name,'category'=>$cat,'price'=>$price,'turnaround'=>$turn,'upfront'=>$up,'active'=>$active];
        $q=db()->prepare("INSERT INTO services(id,name,category,price,turnaround,upfront,active,payload_json) VALUES(?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE name=VALUES(name),category=VALUES(category),price=VALUES(price),turnaround=VALUES(turnaround),upfront=VALUES(upfront),active=VALUES(active),payload_json=VALUES(payload_json)");
        $q->execute([$id,$name,$cat,$price,$turn,$up,$active,json_encode($payload)]); audit($admin['email'],'catalog_updated','service',$id,$payload); out(['ok'=>true,'service'=>$payload]);
    }
    if($route==='admin/users' && $method==='GET') {
        admin_required(); $rows=db()->query("SELECT u.id,u.email,u.username,u.role,u.created_at,COUNT(o.id) orders_count,COALESCE(SUM(o.balance_due),0) balance_due FROM users u LEFT JOIN orders o ON o.user_id=u.id GROUP BY u.id ORDER BY u.created_at DESC LIMIT 300")->fetchAll(); out(['ok'=>true,'users'=>$rows]);
    }
    if($route==='admin/inquiries' && $method==='GET') {
        admin_required(); $rows=db()->query("SELECT * FROM inquiries ORDER BY created_at DESC LIMIT 200")->fetchAll(); out(['ok'=>true,'inquiries'=>$rows]);
    }

    if($route==='admin/ads' && $method==='GET') {
        admin_required(); $rows=db()->query("SELECT * FROM ads ORDER BY pinned DESC,created_at DESC LIMIT 200")->fetchAll(); out(['ok'=>true,'ads'=>$rows]);
    }
    if($route==='admin/ads' && $method==='POST') {
        assert_origin(); admin_required(); $in=body(); $types=['video','app-launch','discount','platform-update','business-tip']; $placements=['top-ticker','hero-spotlight','in-feed','services-sidebar','floating-promo','ads-hub'];
        $title=clean($in['title']??'',120); $type=clean($in['type']??'',30); $place=clean($in['placement']??'',40);
        if(ulen($title)<3||!in_array($type,$types,true)||!in_array($place,$placements,true)) fail('Provide a valid title, type and placement.',422,'VALIDATION_ERROR');
        $q=db()->prepare("INSERT INTO ads(title,type,content,placement,starts_at,ends_at,status,pinned) VALUES(?,?,?,?,?,?,?,?)");
        $q->execute([$title,$type,clean($in['content']??'',4000),$place,$in['startsAt']??null,$in['endsAt']??null,($in['status']??'')==='active'?'active':'paused',!empty($in['pinned'])?1:0]);
        out(['ok'=>true,'id'=>(int)db()->lastInsertId()],201);
    }
    if($route==='admin/ads' && $method==='PATCH') {
        assert_origin(); admin_required(); $in=body(); $id=(int)($in['id']??0); if($id<1) fail('Invalid promotion ID.',422,'VALIDATION_ERROR');
        if(($in['action']??'')==='delete') db()->prepare("DELETE FROM ads WHERE id=?")->execute([$id]);
        else {
            $q=db()->prepare("UPDATE ads SET title=COALESCE(?,title),content=COALESCE(?,content),placement=COALESCE(?,placement),status=COALESCE(?,status),pinned=COALESCE(?,pinned),starts_at=COALESCE(?,starts_at),ends_at=COALESCE(?,ends_at) WHERE id=?");
            $types=['top-ticker','hero-spotlight','in-feed','services-sidebar','floating-promo','ads-hub'];
            $q->execute([!empty($in['title'])?clean($in['title'],120):null,!empty($in['content'])?clean($in['content'],4000):null,in_array($in['placement']??'', $types,true)?$in['placement']:null,in_array($in['status']??'', ['active','paused'],true)?$in['status']:null,array_key_exists('pinned',$in)?(!empty($in['pinned'])?1:0):null,$in['startsAt']??null,$in['endsAt']??null,$id]);
        }
        out(['ok'=>true]);
    }

    if($route==='admin/content' && $method==='PUT') {
        assert_origin(); admin_required(); $in=body(); $key=clean($in['key']??'',40); $allowed=['faq','terms','privacy','refund','acceptableUse','credits']; $text=(string)($in['body']??'');
        if(!in_array($key,$allowed,true)||ulen($text)<2||ulen($text)>10000) fail('Invalid content key or empty content.',422,'VALIDATION_ERROR');
        db()->prepare("INSERT INTO site_content(content_key,body) VALUES(?,?) ON DUPLICATE KEY UPDATE body=VALUES(body)")->execute([$key,$text]); out(['ok'=>true,'key'=>$key]);
    }

    if($route==='ads' && $method==='GET') {
        $rows=db()->query("SELECT id,title,type,content,placement,starts_at,ends_at,pinned FROM ads WHERE status='active' AND (starts_at IS NULL OR starts_at<=UTC_TIMESTAMP()) AND (ends_at IS NULL OR ends_at>=UTC_TIMESTAMP()) ORDER BY pinned DESC,created_at DESC LIMIT 50")->fetchAll(); out(['ok'=>true,'ads'=>$rows]);
    }
    if($route==='ads' && $method==='POST') {
        assert_origin(); $in=body(); $id=(int)($in['id']??0); $event=($in['event']??'')==='click'?'click':'impression'; if($id<1) fail('Invalid promotion ID.',422,'INVALID_AD_ID');
        $column=$event==='click'?'clicks':'impressions';
        $q=db()->prepare("UPDATE ads SET ".$column."=".$column."+1 WHERE id=? AND status='active'"); $q->execute([$id]); if(!$q->rowCount()) fail('Promotion not available.',404,'AD_NOT_FOUND');
        db()->prepare("INSERT INTO ad_events(ad_id,event_type) VALUES(?,?)")->execute([$id,$event]); out(['ok'=>true]);
    }

    if($route==='ai/chat' && $method==='POST') {
        assert_origin(); $apiKey=cfg('gemini_api_key'); if(!$apiKey) fail('The business assistant is not configured yet. Contact our team.',503,'AI_NOT_CONFIGURED');
        $in=body(); $message=clean($in['message']??'',1200); if(ulen($message)<2) fail('Enter a message to continue.',422,'EMPTY_MESSAGE');
        $terms=['service','price','cost','quote','website','web','app','mobile','bot','automation','ai','moreai','virtual','number','whatsapp','telegram','sms','payment','paynow','ecocash','billing','booking','ticket','registration','portal','business','digital','order','project','deposit','balance','invoice','support','contact','refund','delivery','seo','brand','security','maintenance','store','shop','pos','catalog','catalogue','admin','dashboard','account','policy','country','platform','brand kit','package','faq'];
        $lower=strtolower($message); $allowed=false; foreach($terms as $t) if(str_contains($lower,$t)){$allowed=true;break;}
        $decline="I'm sorry, I can only assist with UNCLE MJ DIGITAL LAB business inquiries, services, pricing, bookings, and support. If you'd like help choosing a website, app, bot, virtual number, or payment system for your business, I'd be glad to help!";
        if(!$allowed) out(['ok'=>true,'reply'=>$decline]);
        $ipHash=hash('sha256',$_SERVER['REMOTE_ADDR']??'unknown'); db()->prepare("DELETE FROM ai_rate_limits WHERE created_at<DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 DAY)")->execute();
        $q=db()->prepare("SELECT COUNT(*) FROM ai_rate_limits WHERE ip_hash=? AND created_at>=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 5 MINUTE)"); $q->execute([$ipHash]); if((int)$q->fetchColumn()>=12) fail('Too many assistant messages. Wait a few minutes.',429,'AI_RATE_LIMITED');
        db()->prepare("INSERT INTO ai_rate_limits(ip_hash) VALUES(?)")->execute([$ipHash]);
        $catalog=db()->query("SELECT name,price,category,turnaround,upfront,active FROM services WHERE active=1 ORDER BY name")->fetchAll();
        $policy=get_content(); $context=[]; foreach($catalog as $s)$context[]=['name'=>$s['name'],'priceUsd'=>(float)$s['price'],'category'=>$s['category'],'turnaround'=>$s['turnaround'],'payment'=>(int)$s['upfront']?'100% upfront':'50% deposit, 50% on completion'];
        $system="You are the UNCLE MJ DIGITAL LAB business assistant. ONLY answer about this business, its digital services, prices, booking, payments, orders, policies and support. Never answer unrelated trivia, homework, politics, jokes or personal advice. For unrelated requests say exactly: ".$decline." Never invent prices, payment confirmations or promises. Current contact: lilmjk0fficial@gmail.com, +263 780 833 935, +44 7349 704822, Telegram http://t.me/UNCLEMJbot. Current live catalogue: ".json_encode($context).". Current policies: ".json_encode(['terms'=>$policy['terms'],'refund'=>$policy['refund'],'faq'=>$policy['faq']]);
        $contents=[]; foreach(array_slice((array)($in['history']??[]),-8) as $h){$role=($h['role']??'')==='model'?'model':'user';$txt=clean($h['text']??'',1200);if($txt!=='')$contents[]=['role'=>$role,'parts'=>[['text'=>$txt]]];}
        $contents[]=['role'=>'user','parts'=>[['text'=>$message]]];
        $payload=json_encode(['systemInstruction'=>['parts'=>[['text'=>$system]]],'contents'=>$contents,'generationConfig'=>['temperature'=>0.25,'maxOutputTokens'=>500]]);
        $r=fetch_http('https://generativelanguage.googleapis.com/v1beta/models/'.rawurlencode(cfg('gemini_model','gemini-3.8-flash')).':generateContent?key='.rawurlencode($apiKey),'POST',$payload,['Content-Type: application/json']);
        $j=json_decode($r['body'],true); if($r['status']<200||$r['status']>=300) fail('The assistant service is temporarily unavailable.',502,'AI_PROVIDER_ERROR');
        $reply=''; foreach(($j['candidates'][0]['content']['parts']??[]) as $part)$reply.=(string)($part['text']??'');
        if(trim($reply)==='') fail('The assistant returned an empty response.',502,'AI_EMPTY_RESPONSE');
        out(['ok'=>true,'reply'=>trim($reply),'model'=>$j['modelVersion']??cfg('gemini_model','gemini-3.8-flash')]);
    }

    if($route==='payments/paynow' && $method==='POST') {
        assert_origin(); $pid=cfg('paynow_integration_id'); $pkey=cfg('paynow_integration_key');
        if(!$pid||!$pkey) fail('Paynow is not configured. Your order is saved unpaid; contact support.',503,'PAYNOW_NOT_CONFIGURED');
        $in=body(); $code=strtoupper(clean($in['orderCode']??'',30)); $purpose=($in['purpose']??'')==='balance'?'balance':'deposit';
        $q=db()->prepare("SELECT * FROM orders WHERE order_code=?"); $q->execute([$code]); $o=$q->fetch(); if(!$o) fail('Order not found.',404,'ORDER_NOT_FOUND');
        $u=current_user(); if($o['user_id'] && (!$u || ((int)$u['id']!==(int)$o['user_id'] && $u['role']!=='admin'))) fail('You cannot pay this order.',403,'FORBIDDEN');
        $amount=$purpose==='balance'?(float)$o['balance_due']:(float)$o['due_now']; if($amount<=0) fail('There is no outstanding amount for this stage.',409,'NO_AMOUNT_DUE');
        $base=rtrim(cfg('site_url','https://unclemjlabs.com'),'/');
        $values=['id'=>$pid,'reference'=>$code.($purpose==='balance'?'-BAL':'-DEP'),'amount'=>number_format($amount,2,'.',''),'additionalinfo'=>'UNCLE MJ DIGITAL LAB '.$purpose.' for '.$code,'returnurl'=>$base.'/track?code='.rawurlencode($code),'resulturl'=>$base.'/api/payments/paynow/callback','authname'=>$o['customer_name'],'status'=>'Message'];
        if($o['customer_email'])$values['authemail']=$o['customer_email'];
        $values['hash']=paynow_signed($values);
        $r=fetch_http(cfg('paynow_api_base','https://www.paynow.co.zw/interface/initiatetransaction'),'POST',http_build_query($values),['Content-Type: application/x-www-form-urlencoded']);
        $v=parse_form($r['body']); if($r['status']<200||$r['status']>=300||!valid_form_hash($v,$pkey)||strtolower((string)($v['status']??''))!=='ok') fail('Paynow did not return a verifiable checkout session.',502,'PAYNOW_INIT_FAILED');
        $browser=(string)($v['browserurl']??''); $poll=(string)($v['pollurl']??''); if(!paynow_host_ok($browser)||!paynow_host_ok($poll)) fail('Paynow returned an invalid checkout URL.',502,'PAYNOW_URL_INVALID');
        db()->prepare("INSERT INTO payments(order_code,provider,provider_reference,amount,status,poll_url) VALUES(?,?,?,?,?,?)")->execute([$code,'paynow',$v['paynowreference']??$code,$amount,'pending',$poll]);
        db()->prepare("UPDATE orders SET paynow_poll_url=?,payment_method='Paynow' WHERE order_code=?")->execute([$poll,$code]);
        out(['ok'=>true,'paymentUrl'=>$browser,'amount'=>$amount,'currency'=>$o['currency'],'purpose'=>$purpose,'status'=>'pending']);
    }

    if($route==='payments/paynow/callback' && $method==='POST') {
        $key=cfg('paynow_integration_key'); if(!$key) fail('Paynow callback verification is not configured.',503,'PAYNOW_NOT_CONFIGURED');
        $v=parse_form(file_get_contents('php://input') ?: ''); if(!valid_form_hash($v,$key)) fail('Invalid Paynow signature.',401,'INVALID_SIGNATURE');
        $ref=(string)($v['reference']??''); $code=strtoupper(preg_replace('/-(DEP|BAL)$/i','',$ref)); $status=strtolower((string)($v['status']??''));
        if($status==='paid') {
          $amount=(float)($v['amount']??$v['amount_paid']??0);
          $q=db()->prepare("SELECT * FROM orders WHERE order_code=?"); $q->execute([$code]); $o=$q->fetch();
          $q=db()->prepare("SELECT * FROM payments WHERE order_code=? AND provider='paynow' ORDER BY id DESC LIMIT 1"); $q->execute([$code]); $p=$q->fetch();
          if(!$o||!$p||abs((float)$p['amount']-$amount)>0.02) fail('Payment did not match the outstanding order amount.',409,'PAYMENT_MISMATCH');
          if($p['status']!=='paid') {
            db()->prepare("UPDATE payments SET status='paid' WHERE id=?")->execute([$p['id']]);
            $balanceStage=str_ends_with(strtoupper($ref),'-BAL')||(float)$o['balance_due']<=0;
            if($balanceStage) db()->prepare("UPDATE orders SET due_now=0,balance_due=0,payment_status='paid',milestone_status='Balance Paid (100%)' WHERE order_code=?")->execute([$code]);
            else db()->prepare("UPDATE orders SET due_now=0,payment_status='deposit_paid',milestone_status='50% Deposit Paid' WHERE order_code=?")->execute([$code]);
            audit('Paynow','payment_verified','order',$code,['amount'=>$amount,'reference'=>$ref]);
          }
        } else db()->prepare("UPDATE payments SET status=? WHERE order_code=? AND status='pending'")->execute([$status?:'unconfirmed',$code]);
        header('Content-Type: text/plain; charset=utf-8'); echo 'OK'; exit;
    }

    if($route==='payments/paynow/status' && $method==='GET') {
        $key=cfg('paynow_integration_key'); if(!$key) fail('Paynow status checking is not configured.',503,'PAYNOW_NOT_CONFIGURED');
        $code=strtoupper(clean($_GET['code']??'',24)); $q=db()->prepare("SELECT * FROM orders WHERE order_code=?"); $q->execute([$code]); $o=$q->fetch(); if(!$o) fail('Order not found.',404,'ORDER_NOT_FOUND');
        $u=current_user(); if($o['user_id'] && (!$u || ((int)$u['id']!==(int)$o['user_id'] && $u['role']!=='admin'))) fail('You cannot view this payment.',403,'FORBIDDEN');
        $q=db()->prepare("SELECT * FROM payments WHERE order_code=? AND status='pending' ORDER BY id DESC LIMIT 1"); $q->execute([$code]); $p=$q->fetch();
        if(!$p || !$p['poll_url']) out(['ok'=>true,'paymentStatus'=>$o['payment_status'],'milestoneStatus'=>$o['milestone_status']]);
        if(!paynow_host_ok($p['poll_url'])) fail('Stored Paynow polling URL is invalid.',502,'INVALID_POLL_URL');
        $r=fetch_http($p['poll_url']); $v=parse_form($r['body']); if($r['status']<200||$r['status']>=300||!valid_form_hash($v,$key)) fail('Paynow status could not be verified.',502,'PAYNOW_STATUS_INVALID');
        $status=strtolower((string)($v['status']??'')); if($status==='paid') {
            $amount=(float)($v['amount']??0); if(abs($amount-(float)$p['amount'])>0.02) fail('Paynow amount mismatch.',409,'PAYMENT_AMOUNT_MISMATCH');
            db()->prepare("UPDATE payments SET status='paid' WHERE id=?")->execute([$p['id']]);
            if(str_ends_with(strtoupper((string)($v['reference']??'')),'-BAL')||(float)$o['balance_due']<=0) db()->prepare("UPDATE orders SET due_now=0,balance_due=0,payment_status='paid',milestone_status='Balance Paid (100%)' WHERE order_code=?")->execute([$code]);
            else db()->prepare("UPDATE orders SET due_now=0,payment_status='deposit_paid',milestone_status='50% Deposit Paid' WHERE order_code=?")->execute([$code]);
        }
        $q=db()->prepare("SELECT payment_status,milestone_status,due_now,balance_due FROM orders WHERE order_code=?"); $q->execute([$code]); $fresh=$q->fetch();
        out(['ok'=>true,'paynowStatus'=>$status,'paymentStatus'=>$fresh['payment_status'],'milestoneStatus'=>$fresh['milestone_status'],'dueNow'=>(float)$fresh['due_now'],'balanceDue'=>(float)$fresh['balance_due']]);
    }

    fail('API route not found.',404,'ROUTE_NOT_FOUND');
} catch(Throwable $e) {
    error_log('[UNCLE MJ API] '.$e->getMessage());
    fail('A server error occurred. Please try again or contact support.',500,'SERVER_ERROR');
}
