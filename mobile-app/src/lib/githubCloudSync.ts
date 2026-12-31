import type { CoachSyncBundleV2 } from '../types.ts';

export interface MobileGitHubCloudConfig {
  repoFullName: string; // e.g. "Andque/entrenar-escalada-datos" (MUST be private)
  token: string; // Fine-grained PAT stored only in device localStorage
  branch?: string;
  filePath?: string;
}

export interface MobileGitHubSyncResult {
  remoteBundle: unknown | null;
  commitSha: string | null;
  uploadedAt: string;
}

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function decodeUtf8Base64(b64: string): string {
  const clean = b64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function parseGitHubRepoFullName(raw: string): { owner: string; repo: string } {
  const cleaned = raw
    .trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/\.git$/i, '')
    .replace(/^\/+|\/+$/g, '');
  const parts = cleaned.split('/');
  if (
    parts.length !== 2 ||
    !/^[A-Za-z0-9_.-]{1,100}$/.test(parts[0]) ||
    !/^[A-Za-z0-9_.-]{1,100}$/.test(parts[1])
  ) {
    throw new Error('Repositorio inválido. Usa el formato "usuario/repo-privado".');
  }
  return { owner: parts[0], repo: parts[1] };
}

/**
 * 1-button cloud sync directly from the mobile app to a dedicated PRIVATE GitHub repo
 * (works anywhere without keeping the home PC turned on).
 *
 * Flow:
 * 1. Verifies the repo is PRIVATE (blocks accidental upload of health/sleep/pain logs to public repos).
 * 2. Pulls remote `coach-sync-bundle.json` (if present) and merges locally via caller's idempotent merge.
 * 3. Pushes the freshly merged bundle back to GitHub with commit history.
 */
export async function syncWithGitHubCloudMobile(params: {
  config: MobileGitHubCloudConfig;
  buildOutgoingBundle: () => CoachSyncBundleV2;
  applyIncomingBundle: (incoming: unknown) => {
    addedLogs: number;
    addedSends: number;
    addedCheckins: number;
    updatedPlan: boolean;
  };
  buildMergedBundleAfterPull: (remoteBundle: unknown | null) => CoachSyncBundleV2;
  fetchImpl?: typeof fetch;
}): Promise<{
  mergeStats: {
    addedLogs: number;
    addedSends: number;
    addedCheckins: number;
    updatedPlan: boolean;
  };
  commitSha: string | null;
  uploadedAt: string;
}> {
  const { owner, repo } = parseGitHubRepoFullName(params.config.repoFullName);
  const token = params.config.token.trim();
  if (!token) {
    throw new Error(
      'Introduce tu token personal de GitHub (Fine-grained PAT solo para tu repo privado).'
    );
  }
  const branch = (params.config.branch ?? 'main').trim() || 'main';
  const filePath = (params.config.filePath ?? 'coach-sync-bundle.json').trim().replace(/^\/+/, '');
  if (!filePath || filePath.includes('..')) {
    throw new Error('Ruta de archivo en GitHub inválida.');
  }

  const fetchFn = params.fetchImpl ?? fetch;
  const headers: Record<string, string> = {
    Authorization: `Bearer ${token}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'Content-Type': 'application/json',
  };

  // 1. Privacy gate: require PRIVATE repo
  const repoRes = await fetchFn(
    `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
    { headers }
  );
  if (repoRes.status === 401 || repoRes.status === 403) {
    throw new Error('GitHub rechazó el token (HTTP 401/403). Revisa que tenga permiso Contents: Read & Write.');
  }
  if (!repoRes.ok) {
    throw new Error(`No se encontró el repositorio "${owner}/${repo}" (HTTP ${repoRes.status}).`);
  }
  const repoMeta = (await repoRes.json()) as { private?: boolean };
  if (repoMeta.private !== true) {
    throw new Error(
      `Bloqueado por privacidad: "${owner}/${repo}" es PÚBLICO. Crea un repositorio PRIVADO solo para tus datos (sueño, dolor y sesiones).`
    );
  }

  // 2. Pull remote bundle if it exists
  const encodedPath = filePath.split('/').map(encodeURIComponent).join('/');
  const getUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}?ref=${encodeURIComponent(branch)}`;
  const getRes = await fetchFn(getUrl, { headers });

  let previousSha: string | null = null;
  let remoteBundle: unknown | null = null;

  if (getRes.status === 200) {
    const fileObj = (await getRes.json()) as { sha?: string; content?: string };
    previousSha = typeof fileObj.sha === 'string' ? fileObj.sha : null;
    if (fileObj.content) {
      remoteBundle = JSON.parse(decodeUtf8Base64(fileObj.content));
    }
  } else if (getRes.status !== 404) {
    throw new Error(`Error leyendo la nube en GitHub (HTTP ${getRes.status}).`);
  }

  // 3. Apply remote bundle locally and construct merged bundle to push back
  const mergeStats = remoteBundle
    ? params.applyIncomingBundle(remoteBundle)
    : { addedLogs: 0, addedSends: 0, addedCheckins: 0, updatedPlan: false };

  const mergedToPush = params.buildMergedBundleAfterPull(remoteBundle);

  // 4. Push merged bundle to GitHub private repo
  const putUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodedPath}`;
  const uploadedAt = new Date().toISOString();
  const payload: Record<string, unknown> = {
    message: `sync(mobile): ${uploadedAt.slice(0, 16)} (${mergedToPush.logs.length} logs, ${mergedToPush.sends.length} sends)`,
    content: encodeUtf8Base64(JSON.stringify(mergedToPush, null, 2) + '\n'),
    branch,
  };
  if (previousSha) payload.sha = previousSha;

  const putRes = await fetchFn(putUrl, {
    method: 'PUT',
    headers,
    body: JSON.stringify(payload),
  });
  if (putRes.status === 409) {
    throw new Error('Hubo una actualización paralela en GitHub (HTTP 409). Pulsa de nuevo para re-fusionar.');
  }
  if (!putRes.ok) {
    throw new Error(`Error enviando a la nube GitHub (HTTP ${putRes.status}).`);
  }
  const putJson = (await putRes.json()) as { commit?: { sha?: string } };

  return {
    mergeStats,
    commitSha: putJson.commit?.sha ?? null,
    uploadedAt,
  };
}
