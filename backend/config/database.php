<?php
declare(strict_types=1);

require_once __DIR__ . '/env.php';

/**
 * CareSync AI - Database Configuration & PDO Connection Singleton
 * Reads credentials from `.env` (CARESYNC_DB_HOST, CARESYNC_DB_NAME, CARESYNC_DB_USER, CARESYNC_DB_PASS)
 * with safe local XAMPP defaults when running on localhost.
 */
class Database
{
    private static ?PDO $instance = null;

    public static function getConfig(): array
    {
        $host = getEnvSetting(['CARESYNC_DB_HOST', 'DB_HOST'], '127.0.0.1') ?? '127.0.0.1';
        $port = getEnvSetting(['CARESYNC_DB_PORT', 'DB_PORT'], '3306') ?? '3306';
        $name = getEnvSetting(['CARESYNC_DB_NAME', 'DB_NAME'], 'caresync_ai') ?? 'caresync_ai';
        $user = getEnvSetting(['CARESYNC_DB_USER', 'DB_USER'], 'root') ?? 'root';
        $pass = getEnvSetting(['CARESYNC_DB_PASS', 'DB_PASS'], '') ?? '';

        return [
            'host'     => $host,
            'port'     => $port,
            'dbname'   => $name,
            'username' => $user,
            'password' => $pass,
            'charset'  => 'utf8mb4',
        ];
    }

    public static function getConnection(): PDO
    {
        if (self::$instance instanceof PDO) {
            return self::$instance;
        }

        $cfg = self::getConfig();
        $dsn = sprintf(
            'mysql:host=%s;port=%s;dbname=%s;charset=%s',
            $cfg['host'],
            $cfg['port'],
            $cfg['dbname'],
            $cfg['charset']
        );

        $options = [
            PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES   => false,
        ];

        self::$instance = new PDO($dsn, $cfg['username'], $cfg['password'], $options);
        return self::$instance;
    }
}
