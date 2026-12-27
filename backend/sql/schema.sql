-- ChrisCam.pro Full-Stack Schema (MySQL 8 / MariaDB 10.6+)
-- Run this against your database: mysql -u root -p chriscam_pro < backend/sql/schema.sql

CREATE DATABASE IF NOT EXISTS `chriscam_pro`
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE `chriscam_pro`;

-- 1. Users (clients & admins)
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(190) NOT NULL UNIQUE,
  `password_hash` VARCHAR(255) NOT NULL,
  `role` ENUM('user', 'admin') NOT NULL DEFAULT 'user',
  `stripe_customer_id` VARCHAR(255) NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Client Business & Branding Profiles
CREATE TABLE IF NOT EXISTS `business_profiles` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT UNSIGNED NOT NULL UNIQUE,
  `business_name` VARCHAR(160) DEFAULT '',
  `tagline` VARCHAR(240) DEFAULT '',
  `industry` VARCHAR(120) DEFAULT '',
  `description` TEXT,
  `target_audience` VARCHAR(255) DEFAULT '',
  `goals` TEXT,
  `website_url` VARCHAR(255) DEFAULT '',
  `primary_color` VARCHAR(20) NOT NULL DEFAULT '#2563eb',
  `secondary_color` VARCHAR(20) NOT NULL DEFAULT '#0f172a',
  `accent_color` VARCHAR(20) NOT NULL DEFAULT '#f59e0b',
  `background_color` VARCHAR(20) NOT NULL DEFAULT '#f8fafc',
  `text_color` VARCHAR(20) NOT NULL DEFAULT '#0f172a',
  `font_pairing` VARCHAR(60) NOT NULL DEFAULT 'modern',
  `layout_style` VARCHAR(40) NOT NULL DEFAULT 'clean',
  `logo_url` VARCHAR(500) DEFAULT '',
  `hero_image_url` VARCHAR(500) DEFAULT '',
  `cta_text` VARCHAR(80) NOT NULL DEFAULT 'Get Started',
  `features_list` TEXT,
  `contact_email` VARCHAR(190) DEFAULT '',
  `contact_phone` VARCHAR(60) DEFAULT '',
  `notes` TEXT,
  `status` ENUM('draft', 'submitted', 'approved', 'launched') NOT NULL DEFAULT 'draft',
  `preview_url` VARCHAR(500) NULL,
  `preview_slug` VARCHAR(120) NULL,
  `custom_domain` VARCHAR(255) NULL,
  `preview_deployed_at` TIMESTAMP NULL DEFAULT NULL,
  `submitted_at` TIMESTAMP NULL DEFAULT NULL,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `fk_profiles_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Uploaded Brand Assets (logos, hero images, reference photos)
CREATE TABLE IF NOT EXISTS `brand_assets` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT UNSIGNED NOT NULL,
  `profile_id` INT UNSIGNED NOT NULL,
  `asset_type` ENUM('logo', 'hero', 'gallery', 'zip', 'site_archive') NOT NULL DEFAULT 'gallery',
  `file_name` VARCHAR(255) NOT NULL,
  `file_path` VARCHAR(500) NOT NULL,
  `mime_type` VARCHAR(100) NOT NULL,
  `file_size` INT UNSIGNED NOT NULL DEFAULT 0,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_assets_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_assets_profile` FOREIGN KEY (`profile_id`) REFERENCES `business_profiles` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Services & Pricing
CREATE TABLE IF NOT EXISTS `services` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `title` VARCHAR(160) NOT NULL,
  `slug` VARCHAR(160) NOT NULL UNIQUE,
  `price_cents` INT UNSIGNED NOT NULL DEFAULT 0,
  `price_label` VARCHAR(80) NOT NULL,
  `billing_type` ENUM('one_time', 'monthly', 'custom') NOT NULL DEFAULT 'one_time',
  `icon` VARCHAR(60) NOT NULL DEFAULT 'LayoutTemplate',
  `description` TEXT NOT NULL,
  `features_json` JSON NULL,
  `stripe_product_id` VARCHAR(100) NULL,
  `stripe_price_id` VARCHAR(100) NULL,
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Portfolio Items
CREATE TABLE IF NOT EXISTS `portfolio_items` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `title` VARCHAR(160) NOT NULL,
  `image_url` VARCHAR(500) NOT NULL,
  `overlay_text` VARCHAR(120) DEFAULT '',
  `description` TEXT NOT NULL,
  `tags_json` JSON NULL,
  `live_url` VARCHAR(500) DEFAULT '',
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Footer Social Links
CREATE TABLE IF NOT EXISTS `social_links` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `platform` VARCHAR(60) NOT NULL,
  `label` VARCHAR(80) NOT NULL,
  `url` VARCHAR(500) NOT NULL,
  `icon_key` VARCHAR(40) NOT NULL DEFAULT 'link',
  `sort_order` INT NOT NULL DEFAULT 0,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Contact Form Submissions
CREATE TABLE IF NOT EXISTS `contact_submissions` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `name` VARCHAR(120) NOT NULL,
  `email` VARCHAR(190) NOT NULL,
  `message` TEXT NOT NULL,
  `status` ENUM('new', 'replied', 'archived') NOT NULL DEFAULT 'new',
  `admin_reply` TEXT NULL,
  `replied_at` TIMESTAMP NULL DEFAULT NULL,
  `replied_by` INT UNSIGNED NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_contacts_replier` FOREIGN KEY (`replied_by`) REFERENCES `users` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. E-Commerce Orders
CREATE TABLE IF NOT EXISTS `orders` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT UNSIGNED NOT NULL,
  `stripe_session_id` VARCHAR(255) NULL UNIQUE,
  `stripe_payment_intent_id` VARCHAR(255) NULL,
  `status` ENUM('pending', 'paid', 'completed', 'failed', 'refunded', 'cancelled') NOT NULL DEFAULT 'pending',
  `total_cents` INT UNSIGNED NOT NULL DEFAULT 0,
  `currency` VARCHAR(10) NOT NULL DEFAULT 'usd',
  `brand_snapshot_json` JSON NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `fk_orders_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Order Line Items
CREATE TABLE IF NOT EXISTS `order_items` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `order_id` INT UNSIGNED NOT NULL,
  `service_id` INT UNSIGNED NULL,
  `service_title` VARCHAR(160) NOT NULL,
  `billing_type` ENUM('one_time', 'monthly', 'custom') NOT NULL DEFAULT 'one_time',
  `unit_price_cents` INT UNSIGNED NOT NULL DEFAULT 0,
  `quantity` INT UNSIGNED NOT NULL DEFAULT 1,
  CONSTRAINT `fk_order_items_order` FOREIGN KEY (`order_id`) REFERENCES `orders` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_order_items_service` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Password Reset Tokens
CREATE TABLE IF NOT EXISTS `password_resets` (
  `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  `user_id` INT UNSIGNED NOT NULL,
  `token_hash` VARCHAR(64) NOT NULL UNIQUE,
  `expires_at` DATETIME NOT NULL,
  `used_at` DATETIME NULL DEFAULT NULL,
  `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT `fk_resets_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ==========================================
-- Seed Initial Data (idempotent inserts)
-- ==========================================

INSERT IGNORE INTO `services` (`title`, `slug`, `price_cents`, `price_label`, `billing_type`, `icon`, `description`, `stripe_product_id`, `stripe_price_id`, `sort_order`, `is_active`) VALUES
('Site Audit & Consultation', 'site-audit-consultation', 4900, 'Starts at $49', 'one_time', 'Search', 'A comprehensive technical tear-down of your current site, delivered with a prioritized, actionable fix list.', 'prod_VqR0o2oGRHkLRt', 'price_1Uok8qI1aIqsyOz6kKvj2osy', 1, 1),
('Single-Page Landing Site', 'single-page-landing-site', 9900, 'Starts at $99', 'one_time', 'LayoutTemplate', 'High-converting, lightning-fast, and mobile-responsive. Perfect for local shops or new product launches.', 'prod_VqR01N38CE8n3c', 'price_1Uok8qI1aIqsyOz6k3I8WQLr', 2, 1),
('Personal Portfolio / Blog', 'personal-portfolio-blog', 29900, 'Starts at $299', 'one_time', 'Briefcase', 'Showcase your creative work or writing with a bespoke, effortlessly elegant digital presence.', 'prod_VqR00TkgLFXSby', 'price_1Uok8rI1aIqsyOz6d7p9b3zp', 3, 1),
('React Frontend Migration', 'react-frontend-migration', 49900, 'Starts at $499', 'one_time', 'ArrowRightLeft', 'Rescue your dusty legacy site and upgrade it to a blazing-fast, modern React Single Page Application.', 'prod_VqR0p4OEk3a8Q0', 'price_1Uok8rI1aIqsyOz6CAxXkjzx', 4, 1),
('AI & API Integrations', 'ai-api-integrations', 59900, 'Starts at $599', 'one_time', 'Cpu', 'Automate workflows or add smart functionality using cutting-edge tools like the Gemini API.', 'prod_VqR0yQ2yhhLsiR', 'price_1Uok8sI1aIqsyOz62ODFcLCE', 5, 1),
('E-Commerce Setup', 'ecommerce-setup', 79900, 'Starts at $799', 'one_time', 'ShoppingCart', 'Secure, conversion-optimized digital storefronts designed to scale with your growing revenue.', 'prod_VqR00jv0wTCpKz', 'price_1Uok8xI1aIqsyOz6BfXE6z3m', 6, 1),
('Headless Architecture', 'headless-architecture', 99900, 'Starts at $999', 'one_time', 'Database', 'Decoupled front-end and back-end environments (like a headless PHP API) for ultimate speed and flexibility.', 'prod_VqR14vk3YF1Qwv', 'price_1Uok8yI1aIqsyOz6z2Up6OXD', 7, 1),
('Full-Stack Web App', 'full-stack-web-app', 149900, 'Starts at $1,499', 'one_time', 'MonitorSmartphone', 'A heavy-hitting, custom React front-end seamlessly paired with a robust PHP/MySQL backend.', 'prod_VqR1D2al4v66Bm', 'price_1Uok8yI1aIqsyOz6FSDAgSmC', 8, 1),
('Ongoing Maintenance', 'ongoing-maintenance', 9900, 'Starts at $99/mo', 'monthly', 'Wrench', 'Monthly technical support, security patches, and database backups so you can sleep soundly.', 'prod_VqR14BS09csnif', 'price_1Uok8zI1aIqsyOz6tSZ7AIdm', 9, 1),
('The Enterprise Solution', 'enterprise-solution', 0, 'Custom Quote', 'custom', 'Rocket', 'Sprawling, complex digital infrastructure engineered strictly to your exact, uncompromising specifications.', 'prod_VqR1xuijkPotqt', NULL, 10, 1);

INSERT INTO `portfolio_items` (`title`, `image_url`, `overlay_text`, `description`, `tags_json`, `live_url`, `sort_order`, `is_active`)
SELECT * FROM (
  SELECT 'Marquee Planner' AS t, '/images/marquee.webp' AS i, 'React 19 + Headless PHP' AS o, 'A complex dinner and calendar planning application. Integrates with the TMDB API to calculate "watch time" for shows and automatically blocks out calendar slots. Features a veto system and timeline views.' AS d, '[{"name":"React 19","bg":"bg-cyan-100","text":"text-cyan-700"},{"name":"Vite","bg":"bg-purple-100","text":"text-purple-700"},{"name":"TMDB API","bg":"bg-yellow-100","text":"text-yellow-700"}]' AS tg, 'https://marquee.chrisandemmashow.com' AS l, 1 AS s, 1 AS a
  UNION ALL SELECT 'The Pantry', '/images/pantry-home-page.webp', 'Full Stack PHP', 'A robust nutritional ecosystem. Features a custom "Remix" recipe system, automated macro/micro calculations, and a secure admin portal for content moderation.', '[{"name":"PHP","bg":"bg-indigo-100","text":"text-indigo-700"},{"name":"MySQL","bg":"bg-blue-100","text":"text-blue-700"},{"name":"Auth","bg":"bg-yellow-100","text":"text-yellow-700"}]', 'https://pantry.chrisandemmashow.com', 2, 1
  UNION ALL SELECT 'Hilltop Welding & Maintenance', '/images/hilltop.webp', 'PHP + Tailwind (Build)', 'A full-service digital transformation for a local Ohio Valley business. Features a mobile-optimized responsive design, custom branding, and a high-performance CSS build for lightning-fast load times.', '[{"name":"PHP","bg":"bg-blue-100","text":"text-blue-700"},{"name":"Tailwind CLI","bg":"bg-teal-100","text":"text-teal-700"},{"name":"Branding","bg":"bg-orange-100","text":"text-orange-700"}]', 'https://hilltopweldingandmaintenancellc.com', 3, 1
  UNION ALL SELECT 'Photos UI & API', '/images/mara-central-api-image1.webp', 'React 19 + REST API', 'A decoupled photography platform. A custom PHP REST API serves JSON envelopes with metadata, consumed by a React 19 frontend with custom hooks.', '[{"name":"React 19","bg":"bg-cyan-100","text":"text-cyan-700"},{"name":"REST API","bg":"bg-indigo-100","text":"text-indigo-700"}]', 'https://photos.maracentral.com', 4, 1
  UNION ALL SELECT 'Custom React Portfolio Gallery', '/images/tier1-portfolio1.webp', 'React SPA + Upwork Package', 'A premium, lightning-fast React portfolio designed specifically for artists, writers, and creatives. This is my flagship Tier One package, currently available for commission on Upwork.', '[{"name":"React 19","bg":"bg-cyan-100","text":"text-cyan-700"},{"name":"Tailwind CSS","bg":"bg-teal-100","text":"text-teal-700"},{"name":"Upwork Service","bg":"bg-green-100","text":"text-green-700"}]', 'https://tier-one.maracentral.com', 5, 1
  UNION ALL SELECT 'Wellness Dashboard', '/images/wellness-calculator.webp', 'PHP + Math Logic', 'A health tracking suite featuring a BMI Calculator, Caloric Needs Engine (calculating BMR & TDEE), and a custom Macronutrient Planner.', '[{"name":"PHP","bg":"bg-indigo-100","text":"text-indigo-700"},{"name":"Math Logic","bg":"bg-green-100","text":"text-green-700"}]', 'https://wellness.chrisandemmashow.com', 6, 1
  UNION ALL SELECT 'Sketchy', '/images/sketchy.webp', 'React + Canvas API', 'A browser-based drawing application using the HTML5 Canvas API. Users can draw, save sketches as images, and utilize template backgrounds.', '[{"name":"React","bg":"bg-cyan-100","text":"text-cyan-700"},{"name":"Canvas API","bg":"bg-orange-100","text":"text-orange-700"}]', 'https://sketchy.maracentral.com', 7, 1
  UNION ALL SELECT 'Podcast Platform', '/images/ce1.webp', 'PHP + MySQL', 'Official website for the podcast. Built with a custom PHP/MySQL backend to manage episodes, show notes, and RSS feeds.', '[{"name":"PHP","bg":"bg-indigo-100","text":"text-indigo-700"},{"name":"MySQL","bg":"bg-blue-100","text":"text-blue-700"}]', 'https://chrisandemmashow.com', 8, 1
  UNION ALL SELECT 'Ruby Roo''s BBQ', '/images/ruby-roos.webp', 'React + CSS Themes', 'A themed restaurant website featuring a custom dark/light mode toggle and responsive menu layouts.', '[{"name":"React","bg":"bg-cyan-100","text":"text-cyan-700"},{"name":"CSS Themes","bg":"bg-purple-100","text":"text-purple-700"}]', 'https://bbq.maracentral.com', 9, 1
) AS seed
WHERE NOT EXISTS (SELECT 1 FROM `portfolio_items` LIMIT 1);

INSERT INTO `social_links` (`platform`, `label`, `url`, `icon_key`, `sort_order`, `is_active`)
SELECT * FROM (
  SELECT 'GitHub' AS p, 'GitHub' AS lb, 'https://github.com/ChrisCamJS' AS u, 'github' AS ik, 1 AS s, 1 AS a
  UNION ALL SELECT 'YouTube', 'YouTube', 'https://www.youtube.com/@ChrisThePlantBased', 'youtube', 2, 1
  UNION ALL SELECT 'LinkedIn', 'LinkedIn', 'https://www.linkedin.com/in/christopher-cameron-382b2992/', 'linkedin', 3, 1
  UNION ALL SELECT 'Upwork', 'Upwork', 'https://www.upwork.com/freelancers/~01b5d53ca88901397e?mp_source=share', 'upwork', 4, 1
  UNION ALL SELECT 'Instagram', 'Instagram', 'https://www.instagram.com/chris_cameron_503/', 'instagram', 5, 1
) AS seed
WHERE NOT EXISTS (SELECT 1 FROM `social_links` LIMIT 1);
