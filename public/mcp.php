<?php
/**
 * MCP server for the menu, at /mcp (see .htaccess). Streamable HTTP, stateless
 * and read-only: it answers from menu.json and mcp-tools.json, which the build
 * writes (scripts/agent-files.js). It stores nothing and calls nothing.
 * The tools mirror src/lib/agentTools.js.
 */
declare(strict_types=1);

const VERSIONS = ['2025-11-25', '2025-06-18'];
const MAX_BODY = 65536;
const MAX_RESULTS = 50;

header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Accept, MCP-Protocol-Version, Mcp-Session-Id');
header('Cache-Control: no-store');

function reply(int $status, ?array $body = null): never
{
    http_response_code($status);
    if ($body !== null) {
        header('Content-Type: application/json');
        echo json_encode($body, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    }
    exit;
}

function fail(int $status, mixed $id, int $code, string $message): never
{
    reply($status, ['jsonrpc' => '2.0', 'id' => $id, 'error' => ['code' => $code, 'message' => $message]]);
}

function load(string $file, bool $assoc = true): mixed
{
    return json_decode((string) file_get_contents(__DIR__ . '/' . $file), $assoc);
}

/** Lower-case, accent-free text for matching. */
function normalise(string $text): string
{
    if (class_exists('Normalizer')) {
        $text = preg_replace('/\p{Mn}+/u', '', Normalizer::normalize($text, Normalizer::FORM_D) ?: $text);
    }
    return mb_strtolower($text);
}

function search_menu(array $items, array $args): array
{
    $words = preg_split('/\s+/', normalise((string) ($args['query'] ?? '')), -1, PREG_SPLIT_NO_EMPTY);
    $found = array_values(array_filter($items, function (array $item) use ($words, $args): bool {
        $text = normalise($item['name'] . ' ' . ($item['description'] ?? '') . ' ' . $item['section']);
        foreach ($words as $word) {
            if (!str_contains($text, $word)) {
                return false;
            }
        }
        return (!isset($args['menu']) || $item['menu'] === $args['menu'])
            && (!isset($args['diet']) || in_array($args['diet'], $item['diets'] ?? [], true))
            && (!isset($args['max_price']) || $item['price_min'] <= $args['max_price']);
    }));
    return ['total' => count($found), 'currency' => 'INR', 'items' => array_slice($found, 0, MAX_RESULTS)];
}

function list_menu_sections(array $items): array
{
    $sections = [];
    foreach ($items as $item) {
        $url = $item['section_url'];
        $sections[$url] ??= ['menu' => $item['menu'], 'section' => $item['section'], 'url' => $url, 'items' => 0];
        $sections[$url]['items']++;
    }
    return ['sections' => array_values($sections)];
}

/** Why the arguments are not usable, or null when they are. */
function argument_error(array $args): ?string
{
    foreach (['query', 'menu', 'diet'] as $key) {
        if (isset($args[$key]) && !is_string($args[$key])) {
            return "$key must be a string";
        }
    }
    if (isset($args['query']) && strlen($args['query']) > 200) {
        return 'query is too long';
    }
    if (isset($args['max_price']) && !is_int($args['max_price']) && !is_float($args['max_price'])) {
        return 'max_price must be a number';
    }
    return null;
}

$method = $_SERVER['REQUEST_METHOD'];
if ($method === 'OPTIONS') {
    reply(204);
}
if ($method !== 'POST') {
    header('Allow: POST, OPTIONS');
    fail(405, null, -32000, 'Send JSON-RPC messages with POST. This server has no event stream.');
}

$raw = (string) file_get_contents('php://input', false, null, 0, MAX_BODY + 1);
if (strlen($raw) > MAX_BODY) {
    fail(413, null, -32600, 'Message too large');
}
$message = json_decode($raw, true, 32);
if ($message === null) {
    fail(400, null, -32700, 'Parse error');
}
if (!is_array($message) || ($message['jsonrpc'] ?? null) !== '2.0' || !is_string($message['method'] ?? null)) {
    fail(400, null, -32600, 'Invalid request');
}
if (!array_key_exists('id', $message)) {
    reply(202); // a notification: nothing to answer
}

$id = $message['id'];
$params = is_array($message['params'] ?? null) ? $message['params'] : [];
$result = null;

switch ($message['method']) {
    case 'initialize':
        $wanted = $params['protocolVersion'] ?? null;
        $result = [
            'protocolVersion' => in_array($wanted, VERSIONS, true) ? $wanted : VERSIONS[0],
            'capabilities' => ['tools' => new stdClass()],
            'serverInfo' => ['name' => 'silk-inn-menu', 'title' => 'Hotel Silk Inn Menu', 'version' => '1.0.0'],
            'instructions' => 'Read-only menu of Hotel Silk Inn, Malda. Prices are in Indian rupees.',
        ];
        break;

    case 'ping':
        $result = new stdClass();
        break;

    case 'tools/list':
        // Decoded as objects so an empty "properties" stays {} instead of [].
        $result = ['tools' => load('mcp-tools.json', false)];
        break;

    case 'tools/call':
        $args = is_array($params['arguments'] ?? null) ? $params['arguments'] : [];
        $data = load('menu.json');
        $name = $params['name'] ?? null;
        if ($error = argument_error($args)) {
            $result = ['content' => [['type' => 'text', 'text' => $error]], 'isError' => true];
            break;
        }
        $output = match ($name) {
            'search_menu' => search_menu($data['items'], $args),
            'list_menu_sections' => list_menu_sections($data['items']),
            'get_contact_details' => $data['hotel'],
            default => fail(200, $id, -32602, 'Unknown tool'),
        };
        $result = [
            'content' => [['type' => 'text', 'text' => json_encode($output, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES)]],
            'structuredContent' => $output,
        ];
        break;

    default:
        fail(200, $id, -32601, 'Method not found');
}

reply(200, ['jsonrpc' => '2.0', 'id' => $id, 'result' => $result]);
