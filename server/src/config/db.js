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

      -- Columnas KYC (Conozca a su Cliente / Conductor) para Cédula y Reconocimiento Facial
      ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_status VARCHAR(20) DEFAULT 'UNVERIFIED';
      ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_document_front TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_document_back TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_selfie TEXT;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_submitted_at TIMESTAMPTZ;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_verified_at TIMESTAMPTZ;
      ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_notes TEXT;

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

      -- Índices de optimización de alto rendimiento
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
