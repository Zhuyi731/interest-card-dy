import mysql, { Pool, PoolOptions } from 'mysql2/promise';

// 解析 MYSQL_ADDRESS 环境变量，格式为 host:port。
const parseMySQLAddress = (): { host: string; port: number } => {
  const address = process.env.MYSQL_ADDRESS;
  if (!address) {
    throw new Error('数据库资源初始化失败：MYSQL_ADDRESS 环境变量未设置');
  }

  const lastColonIndex = address.lastIndexOf(':');
  if (lastColonIndex === -1) {
    throw new Error('数据库资源初始化失败：MYSQL_ADDRESS 格式错误，应为 host:port');
  }

  const host = address.substring(0, lastColonIndex);
  const port = Number.parseInt(address.substring(lastColonIndex + 1), 10);
  if (Number.isNaN(port)) {
    throw new Error('数据库资源初始化失败：MYSQL_ADDRESS 端口格式错误');
  }

  return { host, port };
};

let connectionPool: Pool | undefined;
let initPromise: Promise<Pool> | undefined;

async function initPool(): Promise<Pool> {
  const { host, port } = parseMySQLAddress();
  const mysqlUser = process.env.MYSQL_USERNAME;
  const mysqlPassword = process.env.MYSQL_PASSWORD;

  if (!mysqlUser) {
    throw new Error('数据库资源初始化失败：MYSQL_USERNAME 环境变量未设置');
  }
  if (!mysqlPassword) {
    throw new Error('数据库资源初始化失败：MYSQL_PASSWORD 环境变量未设置');
  }

  const dbConfig: PoolOptions = {
    host,
    port,
    user: mysqlUser,
    password: mysqlPassword,
    database: 'myapp',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
  };

  let pool: Pool | undefined;
  try {
    pool = mysql.createPool(dbConfig);
    await pool.execute('SELECT 1');
    console.log('[DEBUG] 数据库连接成功');
    return pool;
  } catch (error: unknown) {
    console.error('[ERROR] 数据库连接失败:', error);
    if (pool) {
      await pool.end().catch(() => undefined);
    }
    throw error;
  }
}

/**
 * 获取数据库连接池。并发调用共享同一次初始化；失败时抛错，下次请求重新尝试。
 */
export async function getConnection(): Promise<Pool> {
  if (connectionPool) {
    return connectionPool;
  }
  if (!initPromise) {
    const attempt = initPool().then(
      (pool) => {
        connectionPool = pool;
        return pool;
      },
      (error: unknown) => {
        if (initPromise === attempt) {
          initPromise = undefined;
        }
        throw error;
      },
    );
    initPromise = attempt;
  }
  return initPromise;
}
