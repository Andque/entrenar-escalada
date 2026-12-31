import type { CoachSyncBundleV2 } from './types.js';

export interface GitHubCloudSyncConfig {
  repoFullName: string; // "owner/private-repo"
  token: string; // Fine-grained PAT (Contents: Read & Write on THAT private repo only)
  branch?: string;
  filePath?: string;
  allowPublicRepo?: boolean; // default false -> blocks public repos to protect health data
  fetchImpl?: typeof fetch;
}

export interface GitHubPullResult {
  repoPrivate: boolean;
  exists: boolean;
  sha: string | null;
  remoteBundle: Record<string, unknown> | null;
}

export interface GitHubPushResult {
  commitSha: string | null;
  contentSha: string | null;
  htmlUrl: string | null;
}

function parseRepoFullName(raw: string): { owner: string; repo: string } {
  const cleaned = raw.trim().replace(/^https?:\/\/github\.com\//i, '').replace(/\.git$/i, '').replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/');
  if (
    parts.length !== 2 ||
    !/^[A-Za-z0-9_.-]{1,100}$/.test(parts[0]) ||
    !/^[A-Za-z0-9_.-]{1,100}$/.test(parts[1])
  ) {
    throw new Error('Repositorio GitHub inválido. Usa el formato "usuario/nombre-repo-privado".');
  }
  return { owner: parts[0], repo: parts[1] };
}

function buildHeaders(token: string): Record<string, string> {
  const trimmed = token.trim();
  if (!trimmed) {
    throw new Error(
      'Falta GITHUB_SYNC_TOKEN (Fine-grained PAT con permiso Contents: Read & Write solo en tu repo privado de datos).'
    );
  }
  return {
    Authorization: `Bearer ${trimmed}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
    'User-Agent': 'entrenar-escalada-sync/1.0',
  };
}

function sanitizeFilePath(raw?: string): string {
  const cleaned = (raw ?? 'coach-sync-bundle.json').trim().replace(/^\/+/, '');
  if (!cleaned || cleaned.includes('..') || !/^[A-Za-z0-9_./-]+$/.test(cleaned)) {
    throw new Error('Ruta de archivo en GitHub inválida (ej. coach-sync-bundle.json).');
  }
  return cleaned;
}

/**
 * Verifies the target repository is PRIVATE (protecting personal health, sleep, HR, and pain logs)
 * and pulls the current `coach-sync-bundle.json` + blob SHA from GitHub Contents API.
 */
export async function pullBundleFromGitHubCloud(
  config: GitHubCloudSyncConfig
): Promise<GitHubPullResult> {
  const { owner, repo } = parseRepoFullName(config.repoFullName);
  const headers = buildHeaders(config.token);
  const branch = (config.branch ?? 'main').trim() || 'main';
  const filePath = sanitizeFilePath(config.filePath);
  const fetchFn = config.fetchImpl ?? fetch;

  // 1. Privacy gate: verify repo exists and is PRIVATE before ever uploading personal health data
  const repoRes = await fetchFn(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
    { headers }
  );
  if (repoRes.status === 401 || repoRes.status === 403) {
    throw new Error('GitHub rechazó el token (HTTP 401/403). Comprueba el PAT y permisos Contents.');
  }
  if (!repoRes.ok) {
    throw new Error(`No se encontró el repositorio GitHub "${owner}/${repo}" (HTTP ${repoRes.status}).`);
  }
  const repoMeta = (await repoRes.json()) as { private?: boolean };
  const repoPrivate = repoMeta.private === true;
  if (!repoPrivate && !config.allowPublicRepo) {
    throw new Error(
      `Bloqueado por privacidad: "${owner}/${repo}" es un repositorio PÚBLICO. Crea un repositorio PRIVADO dedicado para tus datos de entrenamiento, sueño y dolor.`
    );
  }

  // 2. Pull existing file if present
  const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
  const contentUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`;
  const getRes = await fetchFn(contentUrl, { headers });

  if (getRes.status === 404) {
    return { repoPrivate, exists: false, sha: null, remoteBundle: null };
  }
  if (!getRes.ok) {
    throw new Error(`Error leyendo ${filePath} en GitHub (HTTP ${getRes.status}).`);
  }

  const fileObj = (await getRes.json()) as {
    sha?: string;
    content?: string;
    encoding?: string;
  };
  const sha = typeof fileObj.sha === 'string' ? fileObj.sha : null;
  if (!fileObj.content) {
    return { repoPrivate, exists: true, sha, remoteBundle: null };
  }

  const decodedText = Buffer.from(fileObj.content.replace(/\n/g, ''), 'base64').toString('utf-8');
  const remoteBundle = JSON.parse(decodedText) as Record<string, unknown>;
  return { repoPrivate, exists: true, sha, remoteBundle };
}

/**
 * Uploads the merged CoachSyncBundleV2 JSON to the private GitHub repository via Contents API.
 */
export async function pushBundleToGitHubCloud(
  config: GitHubCloudSyncConfig,
  bundle: CoachSyncBundleV2,
  previousSha: string | null,
  commitMessage: string
): Promise<GitHubPushResult> {
  const { owner, repo } = parseRepoFullName(config.repoFullName);
  const headers = buildHeaders(config.token);
  const branch = (config.branch ?? 'main').trim() || 'main';
  const filePath = sanitizeFilePath(config.filePath);
  const fetchFn = config.fetchImpl ?? fetch;

  const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
  const putUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`;
  const contentBase64 = Buffer.from(JSON.stringify(bundle, null, 2) + '\n', 'utf-8').toString('base64');

  const body: Record<string, unknown> = {
    message: commitMessage,
    content: contentBase64,
    branch,
  };
  if (previousSha) {
    body.sha = previousSha;
  }

  const putRes = await fetchFn(putUrl, {
    method: 'PUT',
    headers,
    body: JSON.stringify(body),
  });

  if (putRes.status === 409) {
    throw new Error('Conflicto de versión en GitHub (HTTP 409). Vuelve a pulsar Sincronizar Nube para re-fusionar.');
  }
  if (!putRes.ok) {
    const errText = await putRes.text().catch(() => '');
    throw new Error(`Error subiendo ${filePath} a GitHub (HTTP ${putRes.status}): ${errText.slice(0, 200)}`);
  }

  const out = (await putRes.json()) as {
    commit?: { sha?: string; html_url?: string };
    content?: { sha?: string };
  };
  return {
    commitSha: out.commit?.sha ?? null,
    contentSha: out.content?.sha ?? null,
    htmlUrl: out.commit?.html_url ?? null,
  };
}
