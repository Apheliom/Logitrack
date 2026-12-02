-- ==============================================================================
-- LOGITRACK - SCHEMA COMPLETO DE BASE DE DATOS (POSTGRESQL 15+ / SUPABASE)
-- Compatible con Supabase SQL Editor y PostgreSQL estándar
-- ==============================================================================

-- 1. Habilitar extensión para UUIDs y GIN para JSONB
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 2. Tabla de Usuarios (RBAC + KYC)
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    email VARCHAR(255) UNIQUE NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    role VARCHAR(30) NOT NULL DEFAULT 'CLIENT' CHECK (role IN ('ADMIN', 'DRIVER', 'CLIENT')),
    phone VARCHAR(50),
    is_active BOOLEAN DEFAULT true,
    kyc_status VARCHAR(20) DEFAULT 'UNVERIFIED' CHECK (kyc_status IN ('UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED')),
    kyc_document_front TEXT,
    kyc_document_back TEXT,
    kyc_selfie TEXT,
    kyc_submitted_at TIMESTAMPTZ,
    kyc_verified_at TIMESTAMPTZ,
    kyc_notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Tabla de Repartidores / Vehículos
-- vehicle_type normalizado: MOTORCYCLE, VAN, TRUCK, BICYCLE
CREATE TABLE IF NOT EXISTS drivers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE UNIQUE,
    vehicle_type VARCHAR(50) NOT NULL DEFAULT 'MOTORCYCLE' CHECK (vehicle_type IN ('MOTORCYCLE', 'VAN', 'TRUCK', 'BICYCLE', 'MOTO', 'CAR', 'BIKE')),
    license_plate VARCHAR(30),
    current_lat NUMERIC(10, 7),
    current_lng NUMERIC(10, 7),
    is_available BOOLEAN DEFAULT true,
    status VARCHAR(30) DEFAULT 'IDLE' CHECK (status IN ('IDLE', 'ON_DELIVERY', 'OFFLINE', 'AVAILABLE', 'OFF_DUTY')),
    last_ping TIMESTAMPTZ DEFAULT NOW(),
    kyc_status VARCHAR(20) DEFAULT 'UNVERIFIED' CHECK (kyc_status IN ('UNVERIFIED', 'PENDING', 'VERIFIED', 'REJECTED')),
    kyc_document_front TEXT,
    kyc_document_back TEXT,
    kyc_selfie TEXT,
    kyc_submitted_at TIMESTAMPTZ,
    kyc_verified_at TIMESTAMPTZ,
    kyc_notes TEXT,
    recent_breadcrumbs JSONB DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3.1 Catálogo Maestro de Productos (3FN)
CREATE TABLE IF NOT EXISTS products (
    id VARCHAR(64) PRIMARY KEY DEFAULT uuid_generate_v4()::text,
    name VARCHAR(160) NOT NULL,
    category VARCHAR(80) NOT NULL,
    price NUMERIC(10, 2) NOT NULL CHECK (price >= 0),
    description TEXT NOT NULL,
    image_url TEXT NOT NULL,
    stock INT NOT NULL DEFAULT 50 CHECK (stock >= 0),
    is_active BOOLEAN NOT NULL DEFAULT true,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3.2 Carrito Persistente por Usuario (3FN, clave única usuario-producto)
CREATE TABLE IF NOT EXISTS cart_items (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id VARCHAR(64) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    quantity INT NOT NULL CHECK (quantity > 0),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW(),
    CONSTRAINT uq_cart_user_product UNIQUE (user_id, product_id)
);

-- 4. Tabla de Órdenes de Entrega
CREATE TABLE IF NOT EXISTS orders (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    tracking_number VARCHAR(50) UNIQUE NOT NULL,
    client_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    client_name VARCHAR(150) NOT NULL,
    client_phone VARCHAR(50),
    delivery_address TEXT NOT NULL,
    dest_lat NUMERIC(10, 7) NOT NULL,
    dest_lng NUMERIC(10, 7) NOT NULL,
    priority VARCHAR(20) DEFAULT 'NORMAL' CHECK (priority IN ('LOW', 'NORMAL', 'URGENT')),
    status VARCHAR(30) DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'ASSIGNED', 'IN_TRANSIT', 'DELIVERED', 'FAILED', 'DISPUTED')),
    assigned_driver_id UUID REFERENCES drivers(id) ON DELETE SET NULL,
    signature_data TEXT,
    delivery_notes TEXT,
    client_confirmed_received BOOLEAN DEFAULT NULL,
    client_recipient_relationship VARCHAR(50) DEFAULT 'SELF',
    client_rating INT DEFAULT NULL CHECK (client_rating IS NULL OR (client_rating >= 1 AND client_rating <= 5)),
    client_feedback TEXT DEFAULT NULL,
    client_feedback_at TIMESTAMPTZ DEFAULT NULL,
    total_amount NUMERIC(10, 2) DEFAULT 0.00 CHECK (total_amount >= 0),
    order_items JSONB DEFAULT '[]'::jsonb,
    is_disputed BOOLEAN DEFAULT false,
    dispute_reason TEXT,
    dispute_lat NUMERIC(10, 7),
    dispute_lng NUMERIC(10, 7),
    disputed_at TIMESTAMPTZ,
    dispute_trail JSONB DEFAULT '[]'::jsonb,
    driver_return_ack BOOLEAN DEFAULT false,
    driver_return_ack_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    delivered_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4.0 Detalle Normalizado de Ítems por Orden (3FN con subtotal calculado)
CREATE TABLE IF NOT EXISTS order_items_detail (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    product_id VARCHAR(64) REFERENCES products(id) ON DELETE SET NULL,
    product_name VARCHAR(160) NOT NULL,
    unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
    quantity INT NOT NULL CHECK (quantity > 0),
    subtotal NUMERIC(10, 2) GENERATED ALWAYS AS (unit_price * quantity) STORED,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4.1 Historial de Telemetría GPS de Choferes
CREATE TABLE IF NOT EXISTS driver_location_history (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
    lat NUMERIC(10, 7) NOT NULL,
    lng NUMERIC(10, 7) NOT NULL,
    recorded_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_driver_loc_hist_driver_time ON driver_location_history(driver_id, recorded_at DESC);

-- 4.2 Reportes / Tips de Compañeros Conductores en Entregas Disputadas
CREATE TABLE IF NOT EXISTS dispute_peer_tips (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
    driver_id UUID REFERENCES drivers(id) ON DELETE SET NULL,
    driver_name VARCHAR(150),
    tip_text TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_dispute_peer_tips_order ON dispute_peer_tips(order_id);

-- 4.3 Centro Unificado de Notificaciones
CREATE TABLE IF NOT EXISTS system_notifications (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES users(id) ON DELETE CASCADE,
    role_target VARCHAR(50),
    title VARCHAR(200) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(50) DEFAULT 'INFO',
    reference_id VARCHAR(100),
    is_read BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_sys_notif_target ON system_notifications(role_target, created_at DESC);

-- 5. Tabla de Rutas Optimizadas
CREATE TABLE IF NOT EXISTS delivery_routes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    driver_id UUID REFERENCES drivers(id) ON DELETE CASCADE,
    route_name VARCHAR(100) NOT NULL,
    ordered_order_ids JSONB NOT NULL DEFAULT '[]'::jsonb,
    route_geojson JSONB,
    total_distance_km NUMERIC(8, 2) DEFAULT 0.0,
    estimated_duration_min NUMERIC(8, 2) DEFAULT 0.0,
    status VARCHAR(30) DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'COMPLETED', 'CANCELLED')),
    created_at TIMESTAMPTZ DEFAULT NOW(),
    completed_at TIMESTAMPTZ
);

-- 6. Tabla de Auditoría / Historial de Estados
CREATE TABLE IF NOT EXISTS order_status_logs (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
    previous_status VARCHAR(30),
    new_status VARCHAR(30) NOT NULL,
    changed_by UUID REFERENCES users(id) ON DELETE SET NULL,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ==============================================================================
-- 7. ÍNDICES DE RENDIMIENTO Y NORMALIZACIÓN
-- ==============================================================================

-- Índices estándar de búsqueda rápida e integridad referencial (3FN)
CREATE INDEX IF NOT EXISTS idx_users_role_active     ON users(role, is_active);
CREATE INDEX IF NOT EXISTS idx_products_active_cat   ON products(is_active, category);
CREATE INDEX IF NOT EXISTS idx_products_created      ON products(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_cart_items_user       ON cart_items(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_cart_items_product    ON cart_items(product_id);
CREATE INDEX IF NOT EXISTS idx_orders_tracking       ON orders(tracking_number);
CREATE INDEX IF NOT EXISTS idx_orders_client_user    ON orders(client_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_status         ON orders(status);
CREATE INDEX IF NOT EXISTS idx_orders_driver         ON orders(assigned_driver_id);
CREATE INDEX IF NOT EXISTS idx_orders_created        ON orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_delivered_at   ON orders(delivered_at DESC) WHERE delivered_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_rating         ON orders(client_rating) WHERE client_rating IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_orders_total_amount   ON orders(total_amount) WHERE total_amount > 0;
CREATE INDEX IF NOT EXISTS idx_orders_disputed       ON orders(is_disputed, disputed_at DESC) WHERE is_disputed = true;
CREATE INDEX IF NOT EXISTS idx_order_items_detail_order   ON order_items_detail(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_detail_product ON order_items_detail(product_id);

-- Índice GIN sobre JSONB order_items para consultas de ranking de productos
CREATE INDEX IF NOT EXISTS idx_orders_items_gin      ON orders USING GIN (order_items);

-- Índices de drivers, rutas y notificaciones
CREATE INDEX IF NOT EXISTS idx_drivers_status        ON drivers(status, is_available);
CREATE INDEX IF NOT EXISTS idx_drivers_kyc_status    ON drivers(kyc_status, is_available);
CREATE INDEX IF NOT EXISTS idx_drivers_location      ON drivers(current_lat, current_lng) WHERE current_lat IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_delivery_routes_driver_status ON delivery_routes(driver_id, status);
CREATE INDEX IF NOT EXISTS idx_sys_notif_user_unread ON system_notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_dispute_tips_created  ON dispute_peer_tips(order_id, created_at DESC);

-- Índices de auditoría
CREATE INDEX IF NOT EXISTS idx_order_logs_order      ON order_status_logs(order_id);
CREATE INDEX IF NOT EXISTS idx_order_logs_changed_by ON order_status_logs(changed_by);
CREATE INDEX IF NOT EXISTS idx_order_logs_created    ON order_status_logs(created_at DESC);

-- Índice parcial para órdenes activas (muy frecuentes en despacho)
CREATE INDEX IF NOT EXISTS idx_orders_active         ON orders(status, assigned_driver_id) WHERE status IN ('PENDING', 'ASSIGNED', 'IN_TRANSIT');

-- ==============================================================================
-- 8. CUENTAS INICIALES Y CATÁLOGO BASE
-- Contraseña para todas las cuentas: Password123!
-- ==============================================================================
INSERT INTO users (id, email, password_hash, full_name, role, phone, kyc_status, kyc_verified_at)
VALUES
    ('11111111-1111-1111-1111-111111111111', 'admin@logitrack.com',   '$2a$10$UUWM1YtjlFrdaGtbWLEH6.Unls3TePupkui3PX4KGLmgIRWTnSvci', 'Administrador General',   'ADMIN',  '+58 412 1111111', 'VERIFIED', NOW()),
    ('22222222-2222-2222-2222-222222222222', 'driver1@logitrack.com', '$2a$10$UUWM1YtjlFrdaGtbWLEH6.Unls3TePupkui3PX4KGLmgIRWTnSvci', 'Carlos Mendoza (Moto 01)', 'DRIVER', '+58 414 2222222', 'VERIFIED', NOW()),
    ('33333333-3333-3333-3333-333333333333', 'driver2@logitrack.com', '$2a$10$UUWM1YtjlFrdaGtbWLEH6.Unls3TePupkui3PX4KGLmgIRWTnSvci', 'Luis Pérez (Moto 02)',     'DRIVER', '+58 414 3333333', 'VERIFIED', NOW()),
    ('44444444-4444-4444-4444-444444444444', 'cliente@logitrack.com', '$2a$10$UUWM1YtjlFrdaGtbWLEH6.Unls3TePupkui3PX4KGLmgIRWTnSvci', 'Cliente Demostración',    'CLIENT', '+58 416 4444444', 'VERIFIED', NOW())
ON CONFLICT (email) DO UPDATE SET password_hash = EXCLUDED.password_hash, full_name = EXCLUDED.full_name, kyc_status = 'VERIFIED';

-- Repartidores demo certificados (coordenadas en NULL hasta emisión de GPS móvil real)
INSERT INTO drivers (id, user_id, vehicle_type, license_plate, current_lat, current_lng, is_available, status, kyc_status, kyc_verified_at)
VALUES
    ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '22222222-2222-2222-2222-222222222222', 'MOTORCYCLE', 'AB1C23D', NULL, NULL, true, 'IDLE', 'VERIFIED', NOW()),
    ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '33333333-3333-3333-3333-333333333333', 'MOTORCYCLE', 'XY7Z89W', NULL, NULL, true, 'IDLE', 'VERIFIED', NOW())
ON CONFLICT (user_id) DO UPDATE SET vehicle_type = EXCLUDED.vehicle_type, kyc_status = 'VERIFIED';

-- Catálogo inicial de productos
INSERT INTO products (id, name, category, price, description, image_url, stock, is_active)
VALUES
    ('prod-01', 'Teclado Mecánico Inalámbrico Pro', 'Tecnología', 49.00, 'Switches silenciosos, conexión Bluetooth dual y batería de larga duración.', 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=500&q=80', 40, true),
    ('prod-02', 'Botiquín de Primeros Auxilios Estuche Rígido', 'Salud & Cuidado', 28.50, '45 insumos médicos esenciales de respuesta rápida en estuche impermeable.', 'https://images.unsplash.com/photo-1603398938378-e54eab446dde?auto=format&fit=crop&w=500&q=80', 35, true),
    ('prod-03', 'Café de Origen Tostado Artesanal 500g', 'Gourmet', 18.00, 'Granos arábica seleccionados con tueste medio y notas de caramelo.', 'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?auto=format&fit=crop&w=500&q=80', 60, true),
    ('prod-04', 'Auriculares Inalámbricos Noise Cancelling', 'Audio', 68.00, 'Cancelación activa de ruido ambiental, micrófono de alta definición y 30h de autonomía.', 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=500&q=80', 25, true),
    ('prod-05', 'Kit de Herramientas de Precisión 24 en 1', 'Ferretería', 32.00, 'Puntas imantadas de aleación S2 para electrónica, telefonía y mantenimiento.', 'https://images.unsplash.com/photo-1581783342308-f792dbdd27c5?auto=format&fit=crop&w=500&q=80', 45, true),
    ('prod-06', 'Termo Térmico de Acero Inoxidable 1L', 'Accesorios', 24.00, 'Aislamiento al vacío que conserva bebidas frías 24h y calientes 12h sin condensación.', 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=500&q=80', 50, true)
ON CONFLICT (id) DO NOTHING;

-- ==============================================================================
-- 9. LIMPIEZA DE TABLAS DE NEGOCIO (0 órdenes, 0 rutas, 0 bitácoras)
-- ==============================================================================
TRUNCATE TABLE dispute_peer_tips, order_status_logs, order_items_detail, delivery_routes, driver_location_history, cart_items, system_notifications, orders CASCADE;
