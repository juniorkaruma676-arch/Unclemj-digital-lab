-- UNCLE MJ DIGITAL LAB — Freehostia Chocolate / MySQL 5 compatible schema
SET NAMES utf8mb4;
SET time_zone = '+00:00';

CREATE TABLE IF NOT EXISTS users (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  email VARCHAR(190) NOT NULL,
  google_id VARCHAR(190) NOT NULL,
  username VARCHAR(32) NULL,
  password_hash VARCHAR(255) NULL,
  role ENUM('admin','client') NOT NULL DEFAULT 'client',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_users_email (email),
  UNIQUE KEY uq_users_google_id (google_id),
  UNIQUE KEY uq_users_username (username)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  expires_at DATETIME NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_sessions_user (user_id),
  KEY ix_sessions_expiry (expires_at),
  CONSTRAINT fk_sessions_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS services (
  id VARCHAR(80) NOT NULL PRIMARY KEY,
  name VARCHAR(160) NOT NULL,
  category VARCHAR(100) NOT NULL,
  price DECIMAL(12,2) NOT NULL DEFAULT 0,
  turnaround VARCHAR(100) NOT NULL DEFAULT '',
  upfront TINYINT(1) NOT NULL DEFAULT 0,
  active TINYINT(1) NOT NULL DEFAULT 1,
  payload_json MEDIUMTEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_services_active (active,category)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS orders (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_code VARCHAR(24) NOT NULL,
  user_id INT UNSIGNED NULL,
  customer_name VARCHAR(120) NOT NULL,
  customer_contact VARCHAR(140) NOT NULL,
  customer_email VARCHAR(190) NULL,
  notes TEXT NULL,
  items_json MEDIUMTEXT NOT NULL,
  currency VARCHAR(8) NOT NULL DEFAULT 'USD',
  total_amount DECIMAL(12,2) NOT NULL,
  due_now DECIMAL(12,2) NOT NULL DEFAULT 0,
  balance_due DECIMAL(12,2) NOT NULL DEFAULT 0,
  payment_mode VARCHAR(80) NOT NULL,
  milestone_status VARCHAR(50) NOT NULL DEFAULT 'Pending Deposit',
  payment_status VARCHAR(30) NOT NULL DEFAULT 'unpaid',
  payment_method VARCHAR(40) NULL,
  paynow_poll_url VARCHAR(500) NULL,
  start_date DATE NULL,
  completion_date DATE NULL,
  duration VARCHAR(80) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_orders_code (order_code),
  KEY ix_orders_user (user_id),
  KEY ix_orders_email (customer_email),
  KEY ix_orders_created (created_at),
  CONSTRAINT fk_orders_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS payments (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_code VARCHAR(24) NOT NULL,
  provider VARCHAR(32) NOT NULL,
  provider_reference VARCHAR(160) NULL,
  amount DECIMAL(12,2) NOT NULL,
  status VARCHAR(24) NOT NULL DEFAULT 'pending',
  poll_url VARCHAR(500) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_payments_order (order_code,status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS inquiries (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  customer_name VARCHAR(120) NOT NULL,
  customer_contact VARCHAR(140) NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS audit_log (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  actor VARCHAR(190) NOT NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(40) NOT NULL,
  entity_id VARCHAR(100) NOT NULL,
  details_json TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_audit_entity (entity_type,entity_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ads (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  title VARCHAR(160) NOT NULL,
  type VARCHAR(32) NOT NULL,
  content TEXT NOT NULL,
  placement VARCHAR(40) NOT NULL DEFAULT 'ads-hub',
  starts_at DATETIME NULL,
  ends_at DATETIME NULL,
  status VARCHAR(16) NOT NULL DEFAULT 'paused',
  pinned TINYINT(1) NOT NULL DEFAULT 0,
  impressions BIGINT UNSIGNED NOT NULL DEFAULT 0,
  clicks BIGINT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY ix_ads_status (status,placement)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS site_content (
  content_key VARCHAR(40) NOT NULL PRIMARY KEY,
  body MEDIUMTEXT NOT NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ad_events (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ad_id BIGINT UNSIGNED NOT NULL,
  event_type VARCHAR(20) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_ad_events_ad (ad_id,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS ai_rate_limits (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  ip_hash CHAR(64) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_ai_limits_ip (ip_hash,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS support_updates (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  order_code VARCHAR(24) NOT NULL,
  actor_email VARCHAR(190) NOT NULL,
  message TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_support_order (order_code,created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

INSERT IGNORE INTO services(id,name,category,price,turnaround,upfront,active,payload_json) VALUES
('moreai-basic','MOREAI Basic','AI & Bots',15,'24 Hours',1,1,'{}'),
('moreai-custom','MOREAI Custom Brain','AI & Bots',30,'24-48 Hours',1,1,'{}'),
('virtual-numbers','Virtual Numbers','Virtual Numbers',4.99,'5-30 Mins',1,1,'{}'),
('whatsapp-bots','WhatsApp Bots & Automation','AI & Bots',20,'1-2 Days',1,1,'{}'),
('telegram-bots','Telegram Bots & Mini-Apps','AI & Bots',35,'2-3 Days',1,1,'{}'),
('landing-website','Simple Landing Website','Web & Apps',79,'1-2 Days',0,1,'{}'),
('website-development','Website Development','Web & Apps',149,'2-4 Days',0,1,'{}'),
('ecommerce-store','E-Commerce Online Store','Web & Apps',250,'3-5 Days',0,1,'{}'),
('corporate-website','Corporate Multi-Page Website','Web & Apps',299,'4-6 Days',0,1,'{}'),
('mobile-app','Mobile App (Android & iOS)','Web & Apps',499,'7-14 Days',0,1,'{}'),
('saas-dashboard','SaaS Dashboard & Admin Portal','Web & Apps',399,'6-10 Days',0,1,'{}'),
('billing-systems','Online Billing Systems','Payments',100,'2-3 Days',0,1,'{}'),
('payment-systems','Online Payment Systems','Payments',150,'3-4 Days',0,1,'{}'),
('paynow-integration','Paynow & Multi-Gateway Integration','Payments',120,'1-3 Days',0,1,'{}'),
('registration-portals','Registration Portals','Web & Apps',100,'2-3 Days',0,1,'{}'),
('booking-systems','Booking Systems','Web & Apps',100,'2-4 Days',0,1,'{}'),
('ticketing-systems','Ticketing Systems (QR Codes)','Web & Apps',120,'2-3 Days',0,1,'{}'),
('ai-integrations','AI Integrations & Custom Solutions','AI & Bots',200,'3-5 Days',0,1,'{}'),
('pos-inventory','POS & Inventory System','Payments',220,'3-5 Days',0,1,'{}'),
('brand-uiux','Brand Identity & UI/UX Kit','Growth & Security',90,'1-3 Days',0,1,'{}'),
('seo-speed','SEO & Speed Optimization','Growth & Security',85,'1-2 Days',0,1,'{}'),
('domain-email-ssl','Domain, Business Email & SSL','Growth & Security',60,'Same Day',0,1,'{}'),
('cybersecurity','Cybersecurity Audit & Hardening','Growth & Security',180,'2-4 Days',0,1,'{}'),
('maintenance','Maintenance & Support','Growth & Security',45,'Monthly',1,1,'{}');
