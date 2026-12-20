import dns from "dns";
import https from "https";
import * as cheerio from "cheerio";

/**
 * Web Extraction Security Service
 * Enforces:
 * 1. HTTPS-only protocol.
 * 2. Strict allowlist of authorized outdoor / climbing / mountaineering domains.
 * 3. Blocking of localhost, loopback, private networks, link-local, cloud metadata, and local IPv6.
 * 4. DNS pre-resolution and IP address validation.
 * 5. Strict redirect protection (max 3 redirects, each re-validated against protocol, allowlist, and IP restrictions).
 * 6. Hard request timeout and downloaded byte size limits (max 2MB for HTML).
 * 7. No remote JavaScript execution (static Cheerio parsing only).
 * 8. Elimination of scripts, forms, inputs, and active content.
 * 9. Strict output sanitization (never returning unsanitized HTML).
 */

// Official allowlist of authorized climbing, mountaineering, and outdoor route domains
export const ALLOWED_EXTRACTION_DOMAINS: readonly string[] = Object.freeze([
  "camptocamp.org",
  "mountainproject.com",
  "ukclimbing.com",
  "wikiloc.com",
  "thecrag.com",
  "summitpost.org",
  "escalatroncs.com",
  "enlavertical.com",
  "alpinist.com",
  "climbing.com",
  "desnivel.com",
  "guadarramistas.com",
  "komoot.com",
  "outdooractive.com",
  "alltrails.com",
  "whympr.com",
  "gpx.studio",
  "openrunner.com",
  "trailforks.com",
  "planetmountain.com"
]);

// Maximum limits
export const MAX_EXTRACTION_BYTES = 2 * 1024 * 1024; // 2 MB maximum downloaded payload
export const MAX_EXTRACTION_TIMEOUT_MS = 10000; // 10 seconds timeout
export const MAX_REDIRECT_COUNT = 3; // Max 3 redirect hops

/**
 * Checks if a given domain or hostname belongs to the authorized allowlist.
 * Allows exact match or subdomains of allowed domains (e.g. api.camptocamp.org, media.camptocamp.org).
 */
export function isDomainAllowed(hostname: string): boolean {
  if (!hostname || typeof hostname !== "string") return false;
  const cleanHost = hostname.trim().toLowerCase();

  return ALLOWED_EXTRACTION_DOMAINS.some(allowed => {
    return cleanHost === allowed || cleanHost.endsWith("." + allowed);
  });
}

/**
 * Checks if an IP address (IPv4 or IPv6) is restricted:
 * - Loopback (127.0.0.0/8, ::1)
 * - Private networks (10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16, fc00::/7)
 * - Link-local (169.254.0.0/16, fe80::/10)
 * - Carrier-Grade NAT (100.64.0.0/10)
 * - Broadcast / Multicast / Reserved / Documentation
 * - Cloud metadata endpoints (169.254.169.254, 100.100.100.200)
 */
export function isRestrictedIpAddress(ip: string): boolean {
  if (!ip || typeof ip !== "string") return true;
  const cleanIp = ip.trim().toLowerCase();

  // IPv6 loopback and unspecified
  if (cleanIp === "::1" || cleanIp === "::" || cleanIp === "0:0:0:0:0:0:0:1" || cleanIp === "0:0:0:0:0:0:0:0") {
    return true;
  }

  // IPv4-mapped IPv6 (::ffff:x.x.x.x) or IPv4-translated
  if (cleanIp.startsWith("::ffff:")) {
    const mappedIpv4 = cleanIp.replace("::ffff:", "");
    return isRestrictedIpAddress(mappedIpv4);
  }

  // IPv6 Unique Local (fc00::/7 -> fc00 to fdff)
  if (/^f[cd][0-9a-f]{2}:/i.test(cleanIp)) {
    return true;
  }

  // IPv6 Link-Local Unicast (fe80::/10 -> fe80 to febf)
  if (/^fe[89ab][0-9a-f]:/i.test(cleanIp)) {
    return true;
  }

  // IPv6 Multicast (ff00::/8)
  if (cleanIp.startsWith("ff")) {
    return true;
  }

  // IPv6 Documentation (2001:db8::/32)
  if (cleanIp.startsWith("2001:db8:") || cleanIp.startsWith("2001:0db8:")) {
    return true;
  }

  // IPv4 Check
  const ipv4Parts = cleanIp.split(".");
  if (ipv4Parts.length === 4) {
    const octets = ipv4Parts.map(p => parseInt(p, 10));
    if (octets.some(o => isNaN(o) || o < 0 || o > 255)) return true;

    const [o1, o2, o3] = octets;

    // 0.0.0.0/8 (Current network)
    if (o1 === 0) return true;

    // 10.0.0.0/8 (Private network)
    if (o1 === 10) return true;

    // 100.64.0.0/10 (Carrier-grade NAT)
    if (o1 === 100 && o2 >= 64 && o2 <= 127) return true;

    // 127.0.0.0/8 (Loopback)
    if (o1 === 127) return true;

    // 169.254.0.0/16 (Link-local & AWS/GCP/Azure Metadata: 169.254.169.254)
    if (o1 === 169 && o2 === 254) return true;

    // 172.16.0.0/12 (Private network: 172.16.0.0 - 172.31.255.255)
    if (o1 === 172 && o2 >= 16 && o2 <= 31) return true;

    // 192.0.0.0/24 (IETF Protocol Assignments)
    if (o1 === 192 && o2 === 0 && o3 === 0) return true;

    // 192.0.2.0/24 (TEST-NET-1)
    if (o1 === 192 && o2 === 0 && o3 === 2) return true;

    // 192.168.0.0/16 (Private network)
    if (o1 === 192 && o2 === 168) return true;

    // 198.18.0.0/15 (Network benchmark tests)
    if (o1 === 198 && (o2 === 18 || o2 === 19)) return true;

    // 198.51.100.0/24 (TEST-NET-2)
    if (o1 === 198 && o2 === 51 && o3 === 100) return true;

    // 203.0.113.0/24 (TEST-NET-3)
    if (o1 === 203 && o2 === 0 && o3 === 113) return true;

    // 224.0.0.0/4 (Multicast: 224.0.0.0 - 239.255.255.255)
    if (o1 >= 224 && o1 <= 239) return true;

    // 240.0.0.0/4 (Reserved / Future use)
    if (o1 >= 240) return true;

    // Specific known cloud metadata IPs
    if (cleanIp === "100.100.100.200") return true;

    return false;
  }

  return false;
}

/**
 * Validates a target URL against protocol, hostname, and allowlist.
 */
export function validateExtractionUrl(rawUrl: string): {
  valid: boolean;
  error?: string;
  parsedUrl?: URL;
} {
  if (!rawUrl || typeof rawUrl !== "string" || rawUrl.trim() === "") {
    return { valid: false, error: "La URL es obligatoria." };
  }

  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    return { valid: false, error: "Formato de URL inválido." };
  }

  // 1. Aceptar solo HTTPS
  if (parsed.protocol !== "https:") {
    return {
      valid: false,
      error: "Protocolo no seguro o no permitido. Solo se acepta HTTPS para extracción web."
    };
  }

  const hostname = parsed.hostname.toLowerCase();

  // 2. Reject obvious localhost, link-local, or cloud metadata hostnames
  if (
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.includes("metadata.google") ||
    hostname.includes("metadata.goog")
  ) {
    return {
      valid: false,
      error: "Acceso denegado a nombres de host locales o internos."
    };
  }

  // If the hostname is an IP literal, reject if restricted
  if (isRestrictedIpAddress(hostname)) {
    return {
      valid: false,
      error: "Acceso denegado a direcciones IP locales, privadas o reservadas."
    };
  }

  // 3. Allowlist de dominios de fuentes permitidas
  if (!isDomainAllowed(hostname)) {
    return {
      valid: false,
      error: `Dominio no permitido (${hostname}). Solo se permiten fuentes alpinas autorizadas de escalada y montaña (${ALLOWED_EXTRACTION_DOMAINS.slice(0, 5).join(", ")}, etc.).`
    };
  }

  return { valid: true, parsedUrl: parsed };
}

/**
 * Resolves all DNS records for a hostname and validates each resolved IP.
 * Fails if ANY resolved IP address is private, loopback, or metadata.
 */
export async function resolveAndValidateHost(
  hostname: string,
  dnsResolver = dns.promises
): Promise<{ safe: boolean; error?: string; ipAddresses?: string[] }> {
  try {
    const addresses = await dnsResolver.lookup(hostname, { all: true });
    if (!addresses || addresses.length === 0) {
      return { safe: false, error: "No se pudo resolver el nombre de dominio (sin registros DNS)." };
    }

    const ipList: string[] = [];
    for (const record of addresses) {
      const ip = record.address;
      ipList.push(ip);
      if (isRestrictedIpAddress(ip)) {
        return {
          safe: false,
          error: `El dominio ${hostname} resuelve a una dirección IP restringida o privada (${ip}).`
        };
      }
    }

    return { safe: true, ipAddresses: ipList };
  } catch (err: any) {
    return {
      safe: false,
      error: `Fallo en resolución DNS para ${hostname}: ${err?.message || "Error de DNS"}`
    };
  }
}

/**
 * Downloads a web resource safely:
 * - Enforces HTTPS
 * - Enforces allowlist
 * - Resolves DNS and blocks private IPs
 * - Strictly follows max 3 redirects (each re-validated)
 * - Maximum timeout (default 10s)
 * - Maximum downloaded bytes limit (default 2MB)
 */
export async function safeFetchWebExtraction(
  targetUrl: string,
  options: {
    maxBytes?: number;
    timeoutMs?: number;
    maxRedirects?: number;
    userAgent?: string;
  } = {}
): Promise<{ html: string; finalUrl: string }> {
  const maxBytes = options.maxBytes ?? MAX_EXTRACTION_BYTES;
  const timeoutMs = options.timeoutMs ?? MAX_EXTRACTION_TIMEOUT_MS;
  const maxRedirects = options.maxRedirects ?? MAX_REDIRECT_COUNT;
  const userAgent =
    options.userAgent ??
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

  let currentUrl = targetUrl;
  let redirectHops = 0;

  while (redirectHops <= maxRedirects) {
    // 1. Validate URL syntax, HTTPS protocol, and domain allowlist
    const urlValidation = validateExtractionUrl(currentUrl);
    if (!urlValidation.valid || !urlValidation.parsedUrl) {
      throw new Error(urlValidation.error || "URL no válida para extracción.");
    }

    const parsedUrl = urlValidation.parsedUrl;

    // 2. DNS resolution and IP verification
    const dnsCheck = await resolveAndValidateHost(parsedUrl.hostname);
    if (!dnsCheck.safe) {
      throw new Error(dnsCheck.error || "Validación de IP fallida.");
    }

    // 3. Perform HTTPS GET request with streaming byte counter and abort controller
    const result = await new Promise<{
      statusCode: number;
      location?: string;
      body: string;
    }>((resolve, reject) => {
      let totalBytes = 0;
      let chunks: Buffer[] = [];
      let isSettled = false;

      const req = https.request(
        {
          protocol: "https:",
          hostname: parsedUrl.hostname,
          port: parsedUrl.port ? parseInt(parsedUrl.port, 10) : 443,
          path: parsedUrl.pathname + parsedUrl.search,
          method: "GET",
          headers: {
            "User-Agent": userAgent,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
            "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
            "Connection": "close"
          },
          timeout: timeoutMs
        },
        (res) => {
          const statusCode = res.statusCode || 200;
          const location = res.headers.location;

          // If redirect
          if ([301, 302, 303, 307, 308].includes(statusCode) && location) {
            res.resume(); // discard body
            if (!isSettled) {
              isSettled = true;
              resolve({ statusCode, location, body: "" });
            }
            return;
          }

          res.on("data", (chunk: Buffer) => {
            totalBytes += chunk.length;
            if (totalBytes > maxBytes) {
              res.destroy();
              req.destroy();
              if (!isSettled) {
                isSettled = true;
                reject(
                  new Error(`Límite de tamaño excedido (${maxBytes} bytes). Descarga abortada por seguridad.`)
                );
              }
              return;
            }
            chunks.push(chunk);
          });

          res.on("end", () => {
            if (!isSettled) {
              isSettled = true;
              const fullBuffer = Buffer.concat(chunks);
              resolve({
                statusCode,
                body: fullBuffer.toString("utf-8")
              });
            }
          });

          res.on("error", (err) => {
            if (!isSettled) {
              isSettled = true;
              reject(err);
            }
          });
        }
      );

      req.on("timeout", () => {
        req.destroy();
        if (!isSettled) {
          isSettled = true;
          reject(new Error(`Tiempo de espera agotado (${timeoutMs} ms) al descargar la página.`));
        }
      });

      req.on("error", (err) => {
        if (!isSettled) {
          isSettled = true;
          reject(err);
        }
      });

      req.end();
    });

    // 4. Handle redirects
    if ([301, 302, 303, 307, 308].includes(result.statusCode) && result.location) {
      redirectHops++;
      if (redirectHops > maxRedirects) {
        throw new Error(`Número máximo de redirecciones superado (${maxRedirects}).`);
      }

      // Resolve relative redirect location against current URL
      try {
        const nextUrl = new URL(result.location, currentUrl).href;
        currentUrl = nextUrl;
        continue;
      } catch {
        throw new Error("Redirección con formato de URL inválido.");
      }
    }

    if (result.statusCode < 200 || result.statusCode >= 300) {
      throw new Error(`El servidor remoto respondió con código HTTP ${result.statusCode}.`);
    }

    return {
      html: result.body,
      finalUrl: currentUrl
    };
  }

  throw new Error("Número máximo de redirecciones superado.");
}

/**
 * Sanitizes plain text by removing dangerous control characters and escaping HTML entities.
 */
export function escapeHtml(unsafe: string): string {
  if (!unsafe || typeof unsafe !== "string") return "";
  return unsafe
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Strips HTML tags and script content cleanly to produce safe plain text.
 */
export function stripHtmlToPlainText(html: string): string {
  if (!html || typeof html !== "string") return "";
  return html
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, " ")
    .replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Static HTML sanitization helper.
 * Eliminates scripts, forms, inputs, event handlers, and active content without executing JS.
 */
export function sanitizeWebHtml(rawHtml: string, sourceUrl = "https://www.camptocamp.org"): {
  text: string;
  cleanHtml: string;
  title: string;
  description: string;
} {
  const $ = cheerio.load(rawHtml);
  $("script, style, svg, noscript, iframe, object, embed, applet, form, input, button, select, textarea").remove();
  $("*").each((_, el) => {
    const attribs = (el as any).attribs;
    if (attribs) {
      for (const attr of Object.keys(attribs)) {
        if (attr.toLowerCase().startsWith("on")) $(el).removeAttr(attr);
        if (attr.toLowerCase() === "href" || attr.toLowerCase() === "src") {
          const val = attribs[attr].trim().toLowerCase();
          if (val.startsWith("javascript:") || val.startsWith("vbscript:") || val.startsWith("data:text/html")) {
            $(el).removeAttr(attr);
          }
        }
      }
    }
  });
  const cleanHtml = $.html();
  const text = stripHtmlToPlainText(cleanHtml);
  return {
    text,
    cleanHtml,
    title: $("title").text().trim(),
    description: $('meta[name="description"]').attr("content") || ""
  };
}

// Aliases for test compatibility and clean API
export function validateExternalWebUrl(rawUrl: string): {
  valid: boolean;
  hostname?: string;
  parsedUrl?: URL;
  error?: string;
  reason?: string;
} {
  const res = validateExtractionUrl(rawUrl);
  return {
    valid: res.valid,
    hostname: res.parsedUrl?.hostname,
    parsedUrl: res.parsedUrl,
    error: res.error,
    reason: res.error
  };
}
export const isIpAddressDisallowed = isRestrictedIpAddress;
export const safeFetchExternalWebContent = safeFetchWebExtraction;

/**
 * Sanitizes extracted HTML:
 * 1. Strictly NO remote JavaScript execution (Cheerio static parser only).
 * 2. Removes scripts, forms, buttons, inputs, styles, SVGs, iframes, objects, embeds.
 * 3. Strips all inline event handlers ('onclick', 'onerror', etc.) and javascript: pseudo-protocols.
 * 4. Extracts metadata and sanitized plain text body.
 * 5. Collects safe image candidate URLs (https only, no javascript: or data: uris).
 */
export function sanitizeExtractedHtml(
  rawHtml: string,
  sourceUrl: string
): {
  title: string;
  description: string;
  ogImage: string;
  bodyText: string;
  candidateImages: string[];
} {
  if (!rawHtml || typeof rawHtml !== "string") {
    return {
      title: "",
      description: "",
      ogImage: "",
      bodyText: "",
      candidateImages: []
    };
  }

  // Load in Cheerio (static DOM parser, never executes scripts)
  const $ = cheerio.load(rawHtml, { xmlMode: false });

  // 1. Remove dangerous / active content tags
  $(
    "script, style, svg, noscript, iframe, object, embed, applet, form, input, button, select, textarea, base, meta[http-equiv], link[rel='import']"
  ).remove();

  // 2. Remove navigational clutter
  $("nav, footer, header, .ads, .comments, #comments").remove();

  // 3. Strip all event handlers and javascript: / data: pseudo-protocols from all remaining tags
  $("*").each((_, el) => {
    const attribs = (el as any).attribs;
    if (attribs) {
      for (const attr of Object.keys(attribs)) {
        if (attr.toLowerCase().startsWith("on")) {
          $(el).removeAttr(attr);
        }
        if (attr.toLowerCase() === "href" || attr.toLowerCase() === "src") {
          const val = attribs[attr].trim().toLowerCase();
          if (val.startsWith("javascript:") || val.startsWith("vbscript:") || val.startsWith("data:text/html")) {
            $(el).removeAttr(attr);
          }
        }
      }
    }
  });

  // Extract page metadata
  const rawTitle = $("title").first().text().trim() || $('meta[property="og:title"]').attr("content") || "";
  const rawDesc = $('meta[property="og:description"]').attr("content") || $('meta[name="description"]').attr("content") || "";
  const rawOgImage = $('meta[property="og:image"]').attr("content") || $('meta[name="twitter:image"]').attr("content") || "";

  const title = escapeHtml(rawTitle).substring(0, 300);
  const description = escapeHtml(rawDesc).substring(0, 1000);

  let ogImage = "";
  if (rawOgImage) {
    try {
      const parsedOg = new URL(rawOgImage, sourceUrl);
      if (parsedOg.protocol === "https:") {
        ogImage = parsedOg.href;
      }
    } catch (_) {}
  }

  const candidateImages: string[] = [];
  if (ogImage) candidateImages.push(ogImage);

  // Collect image URLs from anchor links
  $("a").each((_, el) => {
    const href = $(el).attr("href");
    const text = ($(el).text() || "").toLowerCase();
    const titleAttr = ($(el).attr("title") || "").toLowerCase();
    if (href) {
      try {
        const fullLinkUrl = new URL(href, sourceUrl).href;
        if (fullLinkUrl.startsWith("https://") && /\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(fullLinkUrl)) {
          if (/croquis|topo|rese%C3%B1a|resena|esquema|trazado|largos|dibujo|skitch|v%C3%ADa|via|pared|linea|perfil/i.test(fullLinkUrl + text + titleAttr)) {
            candidateImages.unshift(fullLinkUrl);
          } else {
            candidateImages.push(fullLinkUrl);
          }
        }
      } catch (_) {}
    }
  });

  // Collect image URLs from img tags
  $("img").each((_, el) => {
    let src = $(el).attr("src") || $(el).attr("data-src") || $(el).attr("data-lazy-src") || $(el).attr("data-original");
    const srcset = $(el).attr("srcset") || $(el).attr("data-srcset");
    if (srcset) {
      const parts = srcset.split(",").map(p => p.trim().split(" ")[0]).filter(Boolean);
      if (parts.length > 0) {
        src = parts[parts.length - 1];
      }
    }
    const alt = $(el).attr("alt") || "";
    const titleAttr = $(el).attr("title") || "";
    const classAndId = ($(el).attr("class") || "") + " " + ($(el).attr("id") || "");

    if (src) {
      try {
        const fullImgUrl = new URL(src, sourceUrl).href;
        // Strictly HTTPS only
        if (fullImgUrl.startsWith("https://")) {
          const lowerUrl = fullImgUrl.toLowerCase();
          const isJunk = /logo|icon|avatar|badge|button|gravatar|facebook|instagram|twitter|youtube|widgets|smilies|banner/i.test(lowerUrl + alt + classAndId);
          if (!isJunk) {
            if (/topo|croquis|esquema|rese%C3%B1a|resena|mapa|route|via|track|perfil|largos|trazado|dibujo|skitch|pared|linea/i.test(lowerUrl + alt + titleAttr + classAndId)) {
              candidateImages.unshift(fullImgUrl);
            } else {
              candidateImages.push(fullImgUrl);
            }
          }
        }
      } catch (_) {}
    }
  });

  // Safe extracted body text: max 20,000 characters
  let bodyText = $("body").text().replace(/\s+/g, " ").trim();
  if (bodyText.length > 20000) {
    bodyText = bodyText.substring(0, 20000);
  }

  const uniqueImages = Array.from(new Set(candidateImages)).slice(0, 25);

  return {
    title,
    description,
    ogImage,
    bodyText,
    candidateImages: uniqueImages
  };
}
