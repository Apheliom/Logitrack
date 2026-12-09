const { Pool } = require('pg');
require('dotenv').config();

const isProduction = process.env.NODE_ENV === 'production';
let connectionString = process.env.DATABASE_URL || process.env.database || process.env.DATABASE;

// Limpieza automática por si se colocaron corchetes [password] por error
if (connectionString && connectionString.includes(':[')) {
  connectionString = connectionString.replace(/:\[([^\]]+)\]@/, ':$1@');
}

// Supabase requiere SSL: rejectUnauthorized false cuando se conecta desde clientes externos
const isSupabase = connectionString && (
  connectionString.includes('supabase.co') ||
  connectionString.includes('pooler.supabase.com')
);

const poolConfig = {
  connectionString: connectionString || 'postgresql://postgres:postgres@localhost:5432/logitrack',
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
};

if (isSupabase || isProduction) {
  poolConfig.ssl = {
    rejectUnauthorized: false
  };
}

const pool = new Pool(poolConfig);

pool.on('connect', () => {
  console.log('[DB] Conectado exitosamente al pool de PostgreSQL / Supabase.');
});

// Auto-migración defensiva e idempotente de columnas de feedback, índices y roles
const ensureColumns = async () => {
  try {
    await pool.query(`
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS client_confirmed_received BOOLEAN;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS client_recipient_relationship VARCHAR(50);
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS client_rating INT;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS client_feedback TEXT;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS client_feedback_at TIMESTAMPTZ;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS total_amount NUMERIC(10, 2) DEFAULT 0.00;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_items JSONB DEFAULT '[]'::jsonb;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS is_disputed BOOLEAN DEFAULT false;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS dispute_reason TEXT;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS dispute_lat NUMERIC(10, 7);
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS dispute_lng NUMERIC(10, 7);
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS disputed_at TIMESTAMPTZ;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS dispute_trail JSONB DEFAULT '[]'::jsonb;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS driver_return_ack BOOLEAN DEFAULT false;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS driver_return_ack_at TIMESTAMPTZ;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS near_notified_at TIMESTAMPTZ;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS dispute_status VARCHAR(40) DEFAULT 'NONE';
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS driver_arrived_warehouse_at TIMESTAMPTZ;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS dispute_proof_image TEXT;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS dispute_resolution_notes TEXT;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS client_choice VARCHAR(20);
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS dispute_resolved_at TIMESTAMPTZ;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS excluded_driver_id UUID REFERENCES drivers(id) ON DELETE SET NULL;
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS resend_of_order_id UUID REFERENCES orders(id) ON DELETE SET NULL;

      -- Columnas KYC (Conozca a su Cliente / Conductor) para Cédula y Reconocimiento Facial
      ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_status VARCHAR(20) DEFAULT 'UNVERIFIED';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_document_front TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_document_back TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_selfie TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_submitted_at TIMESTAMPTZ;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_verified_at TIMESTAMPTZ;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_notes TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS default_address TEXT;

      ALTER TABLE drivers ADD COLUMN IF NOT EXISTS kyc_status VARCHAR(20) DEFAULT 'UNVERIFIED';
      ALTER TABLE drivers ADD COLUMN IF NOT EXISTS kyc_document_front TEXT;
      ALTER TABLE drivers ADD COLUMN IF NOT EXISTS kyc_document_back TEXT;
      ALTER TABLE drivers ADD COLUMN IF NOT EXISTS kyc_selfie TEXT;
      ALTER TABLE drivers ADD COLUMN IF NOT EXISTS kyc_submitted_at TIMESTAMPTZ;
      ALTER TABLE drivers ADD COLUMN IF NOT EXISTS kyc_verified_at TIMESTAMPTZ;
      ALTER TABLE drivers ADD COLUMN IF NOT EXISTS kyc_notes TEXT;
      ALTER TABLE drivers ADD COLUMN IF NOT EXISTS recent_breadcrumbs JSONB DEFAULT '[]'::jsonb;

      -- Tabla para histórico de telemetría de conductores (migas de pan GPS)
      CREATE TABLE IF NOT EXISTS driver_location_history (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        driver_id UUID NOT NULL REFERENCES drivers(id) ON DELETE CASCADE,
        lat NUMERIC(10, 7) NOT NULL,
        lng NUMERIC(10, 7) NOT NULL,
        recorded_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_driver_loc_hist_driver_time ON driver_location_history(driver_id, recorded_at DESC);

      -- Tabla para reportes y tips de compañeros conductores sobre entregas en disputa
      CREATE TABLE IF NOT EXISTS dispute_peer_tips (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        driver_id UUID REFERENCES drivers(id) ON DELETE SET NULL,
        driver_name VARCHAR(150),
        tip_text TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_dispute_peer_tips_order ON dispute_peer_tips(order_id);

      -- Tabla para centro unificado de notificaciones
      CREATE TABLE IF NOT EXISTS system_notifications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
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

      -- Normalización de constraints de vehículos y estados en drivers
      DO $$
      BEGIN
        ALTER TABLE drivers DROP CONSTRAINT IF EXISTS drivers_vehicle_type_check;
        ALTER TABLE drivers ADD CONSTRAINT drivers_vehicle_type_check 
          CHECK (vehicle_type IN ('MOTORCYCLE', 'VAN', 'TRUCK', 'BICYCLE', 'MOTO', 'CAR', 'BIKE'));
      EXCEPTION WHEN OTHERS THEN NULL;
      END $$;

      DO $$
      BEGIN
        ALTER TABLE drivers DROP CONSTRAINT IF EXISTS drivers_status_check;
        ALTER TABLE drivers ADD CONSTRAINT drivers_status_check 
          CHECK (status IN ('IDLE', 'ON_DELIVERY', 'OFFLINE', 'AVAILABLE', 'OFF_DUTY'));
      EXCEPTION WHEN OTHERS THEN NULL;
      END $$;

      -- Columnas de cliente propietario de la orden (integridad referencial 3FN)
      ALTER TABLE orders ADD COLUMN IF NOT EXISTS client_user_id UUID REFERENCES users(id) ON DELETE SET NULL;

      -- Catálogo maestro de productos (3FN)
      CREATE TABLE IF NOT EXISTS products (
        id VARCHAR(64) PRIMARY KEY DEFAULT gen_random_uuid()::text,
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
      CREATE INDEX IF NOT EXISTS idx_products_active_cat ON products(is_active, category);
      CREATE INDEX IF NOT EXISTS idx_products_created ON products(created_at DESC);

      -- Columnas extendidas de Inventario (SKU, stock mínimo, costo unitario)
      ALTER TABLE products ADD COLUMN IF NOT EXISTS sku VARCHAR(64);
      ALTER TABLE products ADD COLUMN IF NOT EXISTS min_stock INT NOT NULL DEFAULT 5;
      ALTER TABLE products ADD COLUMN IF NOT EXISTS cost_price NUMERIC(10, 2) NOT NULL DEFAULT 0.00;

      -- Movimientos de inventario para bitácora forense
      CREATE TABLE IF NOT EXISTS inventory_movements (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        product_id VARCHAR(64) REFERENCES products(id) ON DELETE SET NULL,
        product_name VARCHAR(160) NOT NULL,
        movement_type VARCHAR(40) NOT NULL,
        quantity_delta INT NOT NULL DEFAULT 0,
        previous_stock INT NOT NULL DEFAULT 0,
        new_stock INT NOT NULL DEFAULT 0,
        order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
        actor_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        notes TEXT,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_inv_mov_created ON inventory_movements(created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_inv_mov_product ON inventory_movements(product_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_inv_mov_type ON inventory_movements(movement_type);

      -- Reseñas y calificaciones de clientes compradores por producto (1 reseña por compra/orden)
      CREATE TABLE IF NOT EXISTS product_reviews (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        product_id VARCHAR(64) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        order_id UUID REFERENCES orders(id) ON DELETE CASCADE,
        rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
        comment TEXT NOT NULL,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      ALTER TABLE product_reviews ADD COLUMN IF NOT EXISTS order_id UUID REFERENCES orders(id) ON DELETE CASCADE;
      ALTER TABLE product_reviews DROP CONSTRAINT IF EXISTS uq_product_review_user;
      CREATE UNIQUE INDEX IF NOT EXISTS uq_product_review_per_order ON product_reviews(product_id, user_id, order_id);
      CREATE INDEX IF NOT EXISTS idx_product_reviews_prod ON product_reviews(product_id, created_at DESC);

      -- Likes en reseñas de productos
      CREATE TABLE IF NOT EXISTS product_review_likes (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        review_id UUID NOT NULL REFERENCES product_reviews(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ DEFAULT NOW(),
        CONSTRAINT uq_review_like_user UNIQUE (review_id, user_id)
      );
      CREATE INDEX IF NOT EXISTS idx_review_likes_review ON product_review_likes(review_id);

      -- Carrito persistente por usuario (3FN)
      CREATE TABLE IF NOT EXISTS cart_items (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        product_id VARCHAR(64) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
        quantity INT NOT NULL CHECK (quantity > 0),
        created_at TIMESTAMPTZ DEFAULT NOW(),
        updated_at TIMESTAMPTZ DEFAULT NOW(),
        CONSTRAINT uq_cart_user_product UNIQUE (user_id, product_id)
      );
      CREATE INDEX IF NOT EXISTS idx_cart_items_user ON cart_items(user_id, updated_at DESC);
      CREATE INDEX IF NOT EXISTS idx_cart_items_product ON cart_items(product_id);

      -- Detalle normalizado de ítems por orden (3FN)
      CREATE TABLE IF NOT EXISTS order_items_detail (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
        product_id VARCHAR(64) REFERENCES products(id) ON DELETE SET NULL,
        product_name VARCHAR(160) NOT NULL,
        unit_price NUMERIC(10, 2) NOT NULL CHECK (unit_price >= 0),
        quantity INT NOT NULL CHECK (quantity > 0),
        subtotal NUMERIC(10, 2) GENERATED ALWAYS AS (unit_price * quantity) STORED,
        created_at TIMESTAMPTZ DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_order_items_detail_order ON order_items_detail(order_id);
      CREATE INDEX IF NOT EXISTS idx_order_items_detail_product ON order_items_detail(product_id);

      -- Semilla idempotente del catálogo base si está vacío
      INSERT INTO products (id, name, category, price, description, image_url, stock, is_active)
      VALUES
        ('prod-01', 'Teclado Mecánico Inalámbrico Pro', 'Tecnología', 49.00, 'Switches silenciosos, conexión Bluetooth dual y batería de larga duración.', 'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=500&q=80', 40, true),
        ('prod-02', 'Botiquín de Primeros Auxilios Estuche Rígido', 'Salud & Cuidado', 28.50, '45 insumos médicos esenciales de respuesta rápida en estuche impermeable.', 'https://images.unsplash.com/photo-1603398938378-e54eab446dde?auto=format&fit=crop&w=500&q=80', 35, true),
        ('prod-03', 'Café de Origen Tostado Artesanal 500g', 'Gourmet', 18.00, 'Granos arábica seleccionados con tueste medio y notas de caramelo.', 'https://images.unsplash.com/photo-1559056199-641a0ac8b55e?auto=format&fit=crop&w=500&q=80', 60, true),
        ('prod-04', 'Auriculares Inalámbricos Noise Cancelling', 'Audio', 68.00, 'Cancelación activa de ruido ambiental, micrófono de alta definición y 30h de autonomía.', 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=500&q=80', 25, true),
        ('prod-05', 'Kit de Herramientas de Precisión 24 en 1', 'Ferretería', 32.00, 'Puntas imantadas de aleación S2 para electrónica, telefonía y mantenimiento.', 'https://images.unsplash.com/photo-1581783342308-f792dbdd27c5?auto=format&fit=crop&w=500&q=80', 45, true),
        ('prod-06', 'Termo Térmico de Acero Inoxidable 1L', 'Accesorios', 24.00, 'Aislamiento al vacío que conserva bebidas frías 24h y calientes 12h sin condensación.', 'https://images.unsplash.com/photo-1602143407151-7111542de6e8?auto=format&fit=crop&w=500&q=80', 50, true)
      ON CONFLICT (id) DO NOTHING;

      -- Semilla idempotente de Chofer 2 (driver2@logitrack.com) si no existe
      INSERT INTO users (id, email, password_hash, full_name, role, phone, is_active, kyc_status, kyc_verified_at)
      VALUES (
        '22222222-2222-2222-2222-222222222222',
        'driver2@logitrack.com',
        '$2a$10$UUWM1YtjlFrdaGtbWLEH6.Unls3TePupkui3PX4KGLmgIRWTnSvci',
        'Carlos Méndez (Chofer 2)',
        'DRIVER',
        '+58 412 555 0202',
        true,
        'VERIFIED',
        NOW()
      )
      ON CONFLICT (email) DO NOTHING;

      INSERT INTO drivers (id, user_id, vehicle_type, license_plate, is_available, status, kyc_status, kyc_verified_at)
      SELECT 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', u.id, 'VAN', 'LOG-202', true, 'IDLE', 'VERIFIED', NOW()
      FROM users u
      WHERE u.email = 'driver2@logitrack.com'
        AND NOT EXISTS (SELECT 1 FROM drivers d WHERE d.user_id = u.id)
      ON CONFLICT (id) DO NOTHING;

      -- Certificar KYC de cuentas demo sembradas en drivers para pruebas inmediatas
      UPDATE drivers
      SET kyc_status = 'VERIFIED',
          kyc_verified_at = COALESCE(kyc_verified_at, NOW())
      WHERE id IN ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb')
        AND (kyc_status IS NULL OR kyc_status = 'UNVERIFIED');

      -- Normalización de constraint de estado en orders (incluye DISPUTED)
      DO $$
      BEGIN
        ALTER TABLE orders DROP CONSTRAINT IF EXISTS orders_status_check;
        ALTER TABLE orders ADD CONSTRAINT orders_status_check
          CHECK (status IN ('PENDING', 'ASSIGNED', 'IN_TRANSIT', 'DELIVERED', 'FAILED', 'DISPUTED'));
      EXCEPTION WHEN OTHERS THEN NULL;
      END $$;

      -- Índices de optimización de alto rendimiento
      CREATE INDEX IF NOT EXISTS idx_users_role_active ON users(role, is_active);
      CREATE INDEX IF NOT EXISTS idx_drivers_kyc_status ON drivers(kyc_status, is_available);
      CREATE INDEX IF NOT EXISTS idx_orders_client_user ON orders(client_user_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_orders_disputed ON orders(is_disputed, disputed_at DESC) WHERE is_disputed = true;
      CREATE INDEX IF NOT EXISTS idx_delivery_routes_driver_status ON delivery_routes(driver_id, status);
      CREATE INDEX IF NOT EXISTS idx_sys_notif_user_unread ON system_notifications(user_id, is_read, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_dispute_tips_created ON dispute_peer_tips(order_id, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_order_logs_changed_by ON order_status_logs(changed_by);
      CREATE INDEX IF NOT EXISTS idx_orders_items_gin ON orders USING GIN (order_items);
      CREATE INDEX IF NOT EXISTS idx_orders_driver_perf ON orders(assigned_driver_id, status);
      CREATE INDEX IF NOT EXISTS idx_orders_rating_perf ON orders(client_rating) WHERE client_rating IS NOT NULL;
    `);
    console.log('[DB] Esquema verificado: columnas, restricciones normalizadas e índices GIN activos.');
  } catch (e) {
    console.warn('[DB Notice] Verificación de columnas de feedback diferida:', e.message);
  }
};
ensureColumns();

pool.on('error', (err) => {
  console.error('[DB Error] Error inesperado en el cliente inactivo de la base de datos:', err.message);
});

module.exports = {
  query: (text, params) => pool.query(text, params),
  pool
};
