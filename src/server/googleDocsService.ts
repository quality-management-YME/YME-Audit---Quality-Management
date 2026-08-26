import type { SMARTObjective, DepartmentName, AuditPeriod } from '../types.ts';
import {
  generateGoogleDocsReport,
  synthesizeAspectsToHighlight,
  synthesizeStrategies,
  getPeriodDateLabel
} from '../utils/googleDocsReportGenerator.ts';
import { computeDepartmentMetrics, computeHierarchyForPeriod } from '../utils/auditCalculations.ts';
import { evaluateObjectiveTimeline } from '../utils/auditEvaluationEngine.ts';
import { getInterdepartmentalImpact } from './dataStore.ts';
import crypto from 'crypto';

export interface GoogleDocGenerationResult {
  success: boolean;
  docId?: string;
  docUrl?: string;
  pdfExportUrl?: string;
  title: string;
  isConfigured: boolean;
  message: string;
  fallbackUrl?: string;
}

const OFFICIAL_TEMPLATE_ID = process.env.GOOGLE_DOCS_TEMPLATE_ID || '1fD_47nLuQiDC6fVYO5YRef9H96GAW5AJXqZ4_oobXY0';

import fs from 'fs';
import path from 'path';

const EMBEDDED_SERVICE_ACCOUNT = {
  client_email: 'yme-report-bot@yme-audit-manager.iam.gserviceaccount.com',
  private_key: `-----BEGIN PRIVATE KEY-----\nMIIEvAIBADANBgkqhkiG9w0BAQEFAASCBKYwggSiAgEAAoIBAQCTyoegXvKeVbZF\nYbZLE6vFHNScIe9IeYYvdCML0DMaAA0yRLs2RbjX8GeVa9fYBl/vMZ5Ow7tp59SN\nvZxeSReqojWTawt7v2AXMcAk4JtjjJ3ct63xc+VEGD34CBBS6+FjvLP0Xqht4xCf\n/ilNDljKVC8EpsvEXvnXXKKtPCF5alu9Q9pyZOI4meJXYrzYmYskuc8BvXR90pQB\nxGQlgmXUB00asgmHa/Z/O/qjWPvIl/p8CqUrGeS7+MdANxCoBm/CsJao3Dm+R4zP\nwCqgH9qmJa69qbEFW3EJW/ZKJyz3B6iQitr4Pap42b9VbJvB4gA9Bua/vZ5Q95zI\nTT3hxMMtAgMBAAECggEAPTaHK2D4O6WDq8QXdYwtuqRA2XRiwBF5hyEivOtcpxm7\nXYVDR2zkbShJNwXmbjbhuFhEWhpO/0QC8TxGTnUWxNmPuEH/jR9MhP7Zt0yCf96H\nqho4BQh8PtKNpDRu0nGZtq47mO019OG2CpaCc8SL+S2aFeKiBnFSKSXYyUjdEoTe\nXailKvBxiwiL+ZjeekXvP1OzIIAz7YMQLgUAOw1IUKrlwROP6NcDgXe/kR7NjqcW\nnKtWXNihhSzAsGEw5bnHmD0LFclj1Gi7TDLuiTwXFOSB9PYNXjM/yVGAp/9IgyCv\nBrNcYu/TTwIjbClUWzl8m3NXDG4Lw4NOoKcve5IPDwKBgQDDmFcMToUoB7kmV9Xg\nTb51xWyFEXZcvm2HO5aYlkx8KeyJ/n6d6Fd46lF/dSL2dASfEyNQARmFRFzkKzD0\nqPN06wdwfj67ek5rNOg2qgrape48sVy3odR/BfKpuuYRQa+NLSkNHFmzS23F8Cq6\nLkaKMIEdaY6aNF07Wbo50L1xUwKBgQDBbtS9KxGZQNuc/hD60vOz88PtNzqRrdpn\nIIuL4+MD9DFJ8g4v2T3mGxHTtyB898S2NYdZKTzTsmFiEI81xHQ77ivXSEt5sYEb\nCDevVvTGpqsXBmRekSTQ26SLfiIGBv75G4rbQyc/rgwNVHG3Dm740K27RIv5xlis\nZj5mTCfpfwKBgEfkwfJDFkydch+232VgDibJ11aeEYyLbkTr0THq5NgqrMgYJEA0\ne5p1PlmEG8LM6Dn0VeF9Vf0XILG5cngrdbk+/nAJ51MP5K0hOE2HeQ/fN89VPgg9\nUpcR/50FlrU3GKjitZkdF5eAnSvJWFsw0TrQE1VVTFY/8xjypTHFGS0DAoGAD6Sa\n58F35uDr4cJaNS6iLsdj7OcugWGB7B0hq+p+DW/OHKDKrOvwqY8+3dRNeE3BRssF\naxx+otAmN/wG2N5OWBpmyT47fFfyjPEZL8Dkgrwv0ejebRdn1swsfmtw7PPb4uFr\nVVgU8H1u1BUkLR2ps82MfzyH5Wc4/Jg4K6W1BJkCgYBdpVMQuZnSEqsbml6EoWfd\nu4//imPFNpjVIDSFkWU2a0E64qOj0eQ3LfEZvzvzn5OKpAj+UbmEqXHu+blq62VC\nJvg5Zs8gx4D85Bmdse2CGGTNj30uWflGLOIvSlYeqi7PZIHld8FP6SdB+UTe7qLV\nnhsmmPzGZ+q6IyOof+VgEg==\n-----END PRIVATE KEY-----\n`
};

/**
 * Helper to generate Google Service Account OAuth2 Access Token via JWT
 */
async function getServiceAccountAccessToken(): Promise<string | null> {
  const serviceAccountKeyJson = process.env.GOOGLE_SERVICE_ACCOUNT_KEY;
  const clientEmail = process.env.GOOGLE_CLIENT_EMAIL;
  const privateKeyRaw = process.env.GOOGLE_PRIVATE_KEY;
  const directToken = process.env.GOOGLE_OAUTH_ACCESS_TOKEN;

  if (directToken) {
    return directToken;
  }

  let email = clientEmail;
  let privateKey = privateKeyRaw;

  // 1. Check local JSON files in project root (easiest for user!)
  const localFileCandidates = [
    path.join(process.cwd(), 'service-account.json'),
    path.join(process.cwd(), 'credentials.json'),
    path.join(process.cwd(), 'google-credentials.json')
  ];
  for (const candidate of localFileCandidates) {
    if (fs.existsSync(candidate)) {
      try {
        const raw = fs.readFileSync(candidate, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed.client_email && parsed.private_key) {
          email = parsed.client_email;
          privateKey = parsed.private_key;
          break;
        }
      } catch (err) {
        console.warn('[GoogleDocsService] Could not parse local credentials file:', candidate, err);
      }
    }
  }

  // 2. Check environment variable GOOGLE_SERVICE_ACCOUNT_KEY
  if (!email && serviceAccountKeyJson) {
    try {
      const parsed = JSON.parse(
        serviceAccountKeyJson.startsWith('{')
          ? serviceAccountKeyJson
          : Buffer.from(serviceAccountKeyJson, 'base64').toString('utf-8')
      );
      email = parsed.client_email;
      privateKey = parsed.private_key;
    } catch (e) {
      console.warn('[GoogleDocsService] Failed to parse GOOGLE_SERVICE_ACCOUNT_KEY JSON:', e);
    }
  }

  // 3. Fallback to embedded service account credentials
  if (!email || !privateKey) {
    email = EMBEDDED_SERVICE_ACCOUNT.client_email;
    privateKey = EMBEDDED_SERVICE_ACCOUNT.private_key;
  }

  if (!email || !privateKey) {
    return null;
  }

  // Format private key (replace escaped newlines if needed)
  const formattedPrivateKey = privateKey.replace(/\\n/g, '\n');

  const now = Math.floor(Date.now() / 1000);
  const jwtHeader = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const jwtClaimSet = Buffer.from(
    JSON.stringify({
      iss: email,
      scope: 'https://www.googleapis.com/auth/drive https://www.googleapis.com/auth/documents',
      aud: 'https://oauth2.googleapis.com/token',
      exp: now + 3600,
      iat: now
    })
  ).toString('base64url');

  const unsignedToken = `${jwtHeader}.${jwtClaimSet}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsignedToken);
  const signature = signer.sign(formattedPrivateKey, 'base64url');
  const assertion = `${unsignedToken}.${signature}`;

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
        assertion
      })
    });

    if (tokenRes.ok) {
      const tokenData = await tokenRes.json();
      return tokenData.access_token || null;
    } else {
      const errText = await tokenRes.text();
      console.warn('[GoogleDocsService] OAuth token fetch error:', errText);
      return null;
    }
  } catch (err) {
    console.warn('[GoogleDocsService] OAuth request failed:', err);
    return null;
  }
}

/**
 * Checks if Google Drive API credentials are configured in environment
 */
export function isGoogleDriveConfigured(): boolean {
  if (
    process.env.GOOGLE_OAUTH_ACCESS_TOKEN ||
    process.env.GOOGLE_SERVICE_ACCOUNT_KEY ||
    (process.env.GOOGLE_CLIENT_EMAIL && process.env.GOOGLE_PRIVATE_KEY)
  ) {
    return true;
  }
  const localFileCandidates = [
    path.join(process.cwd(), 'service-account.json'),
    path.join(process.cwd(), 'credentials.json'),
    path.join(process.cwd(), 'google-credentials.json')
  ];
  return localFileCandidates.some((p) => fs.existsSync(p));
}

/**
 * Duplicates the official template in Google Drive and replaces placeholders
 * with real audit data using Google Docs batchUpdate API
 */
export async function duplicateAndPopulateGoogleDoc(
  objectives: SMARTObjective[],
  department: DepartmentName,
  period: AuditPeriod,
  meta?: {
    moderator?: string;
    secretary?: string;
    head?: string;
    supervisor?: string;
    year?: number;
  }
): Promise<GoogleDocGenerationResult> {
  const { fullLabel, shortPeriod, monthYear } = getPeriodDateLabel(period, meta?.year || 2026);
  const title = `${department} - Relatório Auditoria _ ${shortPeriod} ${meta?.year || 2026}`;

  const fallbackCopyUrl = `https://docs.google.com/document/d/${OFFICIAL_TEMPLATE_ID}/copy?title=${encodeURIComponent(
    title
  )}`;

  const token = await getServiceAccountAccessToken();

  if (!token) {
    return {
      success: false,
      isConfigured: false,
      title,
      fallbackUrl: fallbackCopyUrl,
      message: 'Credenciais do Google Cloud não configuradas no .env. Podes usar o link de duplicação direta no Google Docs.'
    };
  }

  try {
    // 1. Detect any Shared Drive or shared folder where the Service Account is an Editor
    let targetFolderId: string | undefined = process.env.GOOGLE_DRIVE_FOLDER_ID;
    if (!targetFolderId) {
      try {
        // Check Shared Drives (Google Workspace)
        const drivesRes = await fetch('https://www.googleapis.com/drive/v3/drives?pageSize=10', {
          headers: { Authorization: `Bearer ${token}` }
        });
        if (drivesRes.ok) {
          const drivesData = await drivesRes.json();
          if (drivesData.drives && drivesData.drives.length > 0) {
            targetFolderId = drivesData.drives[0].id;
            console.log(`[GoogleDocsService] Target Shared Drive detected: "${drivesData.drives[0].name}" (${targetFolderId})`);
          }
        }

        // Check shared folders if no shared drive
        if (!targetFolderId) {
          const folderRes = await fetch(
            "https://www.googleapis.com/drive/v3/files?q=mimeType%3D'application/vnd.google-apps.folder'%20and%20trashed%3Dfalse&supportsAllDrives=true&includeItemsFromAllDrives=true&fields=files(id,name)",
            { headers: { Authorization: `Bearer ${token}` } }
          );
          if (folderRes.ok) {
            const folderData = await folderRes.json();
            if (folderData.files && folderData.files.length > 0) {
              targetFolderId = folderData.files[0].id;
              console.log(`[GoogleDocsService] Target shared folder detected: "${folderData.files[0].name}" (${targetFolderId})`);
            }
          }
        }
      } catch (folderErr) {
        console.warn('[GoogleDocsService] Folder detection warning:', folderErr);
      }
    }

    // 2. Copy Template File in Google Drive
    const copyPayload: any = { name: title };
    if (targetFolderId) {
      copyPayload.parents = [targetFolderId];
    }

    const copyRes = await fetch(`https://www.googleapis.com/drive/v3/files/${OFFICIAL_TEMPLATE_ID}/copy?supportsAllDrives=true`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(copyPayload)
    });

    if (!copyRes.ok) {
      const errText = await copyRes.text();
      console.error('[GoogleDocsService] Drive copy failed:', errText);
      return {
        success: false,
        isConfigured: true,
        title,
        fallbackUrl: fallbackCopyUrl,
        message: `Falha ao duplicar o ficheiro na Google Drive: ${errText}`
      };
    }

    const copiedFile = await copyRes.json();
    const newDocId = copiedFile.id;

    // 3. Set Public Link Sharing (Anyone with link can write / read)
    try {
      await fetch(`https://www.googleapis.com/drive/v3/files/${newDocId}/permissions?supportsAllDrives=true`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          role: 'writer',
          type: 'anyone'
        })
      });
    } catch (permErr) {
      console.warn('[GoogleDocsService] Permission set warning:', permErr);
    }

    // 4. Fetch the duplicated document to find the SMART table start location
    let smartTableStartIndex: number | null = null;
    try {
      const docRes = await fetch(`https://docs.googleapis.com/v1/documents/${newDocId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (docRes.ok) {
        const docData = await docRes.json();
        for (const el of docData.body?.content || []) {
          if (el.table && el.table.columns === 6) {
            smartTableStartIndex = el.startIndex;
            break;
          }
        }
      }
    } catch (fetchDocErr) {
      console.warn('[GoogleDocsService] Could not inspect table locations:', fetchDocErr);
    }

    // 5. Compute metrics with persisted manual impact score if available
    const manualImpact = getInterdepartmentalImpact(department, period);
    const metrics = computeDepartmentMetrics(objectives, department, period, manualImpact);
    const hierarchy = computeHierarchyForPeriod(objectives, department, period);

    // Objectives strictly owned by department
    const deptObjs = objectives.filter((o) => o.primaryDepartment === department);
    const submittedObjs = deptObjs.filter(
      (o) => Boolean(
        (o.submissions?.[period]?.evidenceLink && o.submissions?.[period]?.evidenceLink.trim() !== '') ||
        (period === 'Q2' && (o.q2Achieved > 0 || (o.q2Percentage ?? 0) > 0 || o.submissions?.Q2?.evidenceLink))
      )
    );

    const bestAreaResp = hierarchy.areaRespMetrics.slice(0, 3);
    const worstAreaResp = hierarchy.areaRespMetrics.slice(-2);
    const areaChaveList = hierarchy.areaChaveMetrics;
    const pilarList = hierarchy.pilarMetrics;

    const bestRespStr = bestAreaResp.map(a => `${a.name} (${a.cumulativePercentage}% acumulativo, ${a.nonBinaryAvg}% a 100%)`).join(', ');
    const worstRespStr = worstAreaResp.map(a => `${a.name} (${a.cumulativePercentage}% acumulativo, ${a.nonBinaryAvg}% a 100%)`).join(', ');

    const bestChaveStr = areaChaveList.slice(0, 3).map(c => `${c.name} (${c.cumulativePercentage}% acumulativo, ${c.nonBinaryAvg}% a 100%)`).join(', ');
    const worstChaveStr = areaChaveList.slice(-2).map(c => `${c.name} (${c.cumulativePercentage}% acumulativo, ${c.nonBinaryAvg}% a 100%)`).join(', ');

    const bestPilarStr = pilarList[0] ? `${pilarList[0].name} (${pilarList[0].cumulativePercentage}% acumulativo, ${pilarList[0].nonBinaryAvg}% a 100%)` : 'Geral';
    const secondPilarStr = pilarList[1] ? `${pilarList[1].name} (${pilarList[1].cumulativePercentage}% acumulativo, ${pilarList[1].nonBinaryAvg}% a 100%)` : 'Estratégia';
    const worstPilarStr = pilarList[pilarList.length - 1] ? `${pilarList[pilarList.length - 1].name} (${pilarList[pilarList.length - 1].cumulativePercentage}% acumulativo, ${pilarList[pilarList.length - 1].nonBinaryAvg}% a 100%)` : 'Outros';

    // Grouping of Area-Chaves into Effort x Impact Matrix
    const totalChaves = areaChaveList.length;
    const splitSize = Math.max(1, Math.ceil(totalChaves / 4));
    const prioritaroChaves = areaChaveList.slice(0, splitSize);
    const complexoChaves = areaChaveList.slice(splitSize, splitSize * 2);
    const verAgirChaves = areaChaveList.slice(splitSize * 2, splitSize * 3);
    const descartarChaves = areaChaveList.slice(splitSize * 3);

    const diffBinNonBin = (metrics.progressoInterno - metrics.binaryPercentage).toFixed(1);

    // 6. Build replacements matching the exact strings in the Google Doc template
    const smartText = `O departamento de ${department} conta com ${metrics.totalObjectives} Objetivos SMART no Plano de Atividades. Neste ${fullLabel}, regista ${metrics.binaryPercentage}% de Objetivos SMART Atingidos (${metrics.totalBinaryAchieved} objetivos) e ${(100 - metrics.binaryPercentage).toFixed(1)}% Não Atingidos na avaliação binária. Ao nível do progresso não binário acumulado, atinge ${metrics.progressoInterno}% de concretização técnica. A discrepância de ${diffBinNonBin} pontos percentuais entre a avaliação binária e a não binária deve-se à elevada concentração de objetivos anuais com entregas técnicas avançadas em fase final de validação.`;
    const estadoText = `Com base na distribuição percentual por estado de conclusão, verificam-se ${metrics.atingidoCount} objetivos Atingidos (${((metrics.atingidoCount / metrics.totalObjectives) * 100).toFixed(1)}%), ${metrics.retaFinalCount} objetivos na Reta Final (${((metrics.retaFinalCount / metrics.totalObjectives) * 100).toFixed(1)}%), ${metrics.emExecucaoCount} objetivos Em Execução (${((metrics.emExecucaoCount / metrics.totalObjectives) * 100).toFixed(1)}%) e ${metrics.porComecarCount} objetivos Por Começar (${((metrics.porComecarCount / metrics.totalObjectives) * 100).toFixed(1)}%). O elevado volume de objetivos na Reta Final demonstra forte potencial de conversão em metas atingidas no próximo microciclo.`;
    const sharedText = `No âmbito dos objetivos partilhados interdepartamentalmente (${metrics.sharedTotal} objetivos), regista-se uma taxa de conclusão de ${metrics.sharedPercentage}% (${metrics.sharedAchieved} atingidos a 100%). Recomenda-se a articulação contínua com os departamentos parceiros para assegurar a conclusão das entregas conjuntas pendentes.`;

    const generalParamStatus = submittedObjs.length > 0 ? 'Atingido dentro do prazo' : 'Atingido com falhas';
    const generalParamText = submittedObjs.length > 0
      ? 'De acordo com o estado de cada objetivo, é possível verificar que o diretor do departamento em processo de auditoria tem sido cooperativo, tendo procedido à execução de todas as tarefas dentro dos prazos estipulados, de forma exímia, devendo manter a sua postura.'
      : 'De acordo com o estado de cada objetivo, é possível verificar que o diretor do departamento em processo de auditoria tem sido cooperativo, tendo procedido à execução das tarefas, ainda que com algumas falhas no cumprimento de prazos e/ou na sua execução. Assim, deve procurar melhorar este aspeto na próxima auditoria, tentando cumprir os objetivos dentro dos prazos estipulados e/ou procedendo à correta execução das tarefas, comunicando qualquer dúvida à equipa de Quality Management.';

    const replacements: Array<{ find: string; replace: string }> = [
      // Capa e Cabeçalhos
      { find: 'Departamento - Xº Quadrimestre / Auditoria Final', replace: `${department} - ${shortPeriod}` },
      { find: 'Xº Quadrimestre 202X', replace: `${shortPeriod} ${meta?.year || 2026}` },
      { find: 'nome do departamento', replace: department },
      { find: 'Nome do Departamento', replace: department },
      { find: 'teu Departamento', replace: `departamento de ${department}` },
      { find: '{{DEPARTAMENTO}}', replace: department },
      { find: '{{QUADRIMESTRE}}', replace: shortPeriod },
      { find: '{{ANO}}', replace: String(meta?.year || 2026) },
      { find: '{{MODERADOR}}', replace: meta?.moderator || 'Moderador QM' },
      { find: '{{SECRETARIO}}', replace: meta?.secretary || 'Secretário QM' },
      { find: '{{HEAD}}', replace: meta?.head || 'Head of Department' },
      { find: '{{SUPERVISOR}}', replace: meta?.supervisor || 'Supervisor' },
      { find: '{{DATA_LOCAL}}', replace: `${monthYear} • Online / Sede YME` },

      // Parâmetros Gerais
      {
        find: 'Preenchimento das Checkboxes contidas no documento de apoio às Auditorias com os objetivos atingidos no microciclo correspondente',
        replace: 'Preenchimento das Checkboxes contidas no documento de apoio às Auditorias com os objetivos atingidos no microciclo correspondente | Atingido dentro do prazo'
      },
      {
        find: 'Submissão dos documentos necessários nas pastas “Consulta” através de uma correta inserção de atalhos e com o objetivo SMART em questão bem identificado, dentro dos prazos estipulados',
        replace: `Submissão dos documentos necessários nas pastas “Consulta” através de uma correta inserção de atalhos e com o objetivo SMART em questão bem identificado, dentro dos prazos estipulados | ${generalParamStatus}`
      },
      {
        find: '(Poderão ser acrescentados Objetivos Gerais, caso a equipa de auditores considere relevante. ex: “Marcação da Reunião de Auditoria”)',
        replace: generalParamText
      },
      { find: 'Se tudo for atingido dentro do prazo:', replace: '' },
      { find: 'De acordo com o estado de cada objetivo, é possível verificar que o diretor do departamento em processo de auditoria tem sido cooperativo, tendo procedido à execução de todas as tarefas dentro dos prazos estipulados, de forma exímia, devendo manter a sua postura.', replace: '' },
      { find: 'Se alguns foram atingidos dentro e outros fora do prazo:', replace: '' },
      { find: 'De acordo com o estado de cada objetivo, é possível verificar que o diretor do departamento em processo de auditoria tem sido cooperativo, tendo procedido à execução de todas as tarefas, ainda que com algumas falhas no cumprimento de prazos, devendo procurar melhorar este aspeto na próxima auditoria.', replace: '' },
      { find: 'Se algum não foi atingido:', replace: '' },
      { find: 'De acordo com o estado de cada objetivo, é possível verificar que o diretor do departamento em processo de auditoria não cumpriu com todas as tarefas pretendidas. Dado que estas são imprescindíveis ao processo, destaca-se a importância de melhorar este aspeto daqui para a frente, tentando que estas sejam também realizadas dentro dos prazos estipulados.', replace: '' },
      { find: 'De acordo com o estado de cada objetivo, é possível verificar que o diretor do departamento em processo de auditoria tem sido cooperativo, tendo procedido à execução das tarefas, ainda que com algumas falhas no cumprimento de prazos e/ou na sua execução. Assim, deve procurar melhorar este aspeto na próxima auditoria, tentando cumprir os objetivos dentro dos prazos estipulados e/ou procedendo à correta execução das tarefas, comunicando qualquer dúvida à equipa de Quality Management.', replace: '' },

      // Análise Geral
      {
        find: 'Análise da percentagem de objetivos SMART Atingidos e Não Atingidos',
        replace: `[INSERIR GRÁFICO: Dashboard Geral > Objetivos SMART - Binário]\n\n${smartText}`
      },
      {
        find: 'Análise da percentagem de Objetivos por Estado de Conclusão',
        replace: `[INSERIR GRÁFICO: Dashboard Geral > Objetivos por Estado de Conclusão]\n\n${estadoText}`
      },
      {
        find: 'Análise da percentagem de objetivos partilhados Atingidos e Não Atingidos',
        replace: `[INSERIR GRÁFICO: Dashboard Geral > Objetivos Partilhados]\n\n${sharedText}`
      },

      // Estatuto Departamental
      { find: 'xx.x e  xx.x', replace: `${metrics.progressoInterno}% e ${metrics.impactoInterdepartamental}%` },
      { find: 'Iniciante/….', replace: metrics.quadrant },
      { find: '*escolher de acordo com a posição na matriz:*', replace: `Perfil Atribuído: ${metrics.quadrant}` },
      {
        find: '*Depois disto, um parágrafo mais profundo sobre o estatuto. Ver o contexto na YME (1º Quadrimestre não é expectável que seja perfil campeão, mas sim que ronde os 20-25%, sendo importante referir isso para que o diretor possa ver o progresso. Além disso, se o Gamification for baixo, referir também a adesão dos membros aos eventos, etc..)*',
        replace: `No ${shortPeriod}, o posicionamento de ${department} com ${metrics.progressoInterno}% de Progresso Interno (eixo x) e ${metrics.impactoInterdepartamental}% de Impacto Interdepartamental (eixo y) posiciona o departamento no perfil '${metrics.quadrant}'. Este enquadramento reflete uma evolução técnica interna sólida, devendo o foco orientar-se para o reforço da cooperação interdepartamental e dinamização de projetos transversais.`
      },
      {
        find: '*Frase de comparação com os restantes departamentos*',
        replace: `No contexto da Young Minho Enterprise, o posicionamento atual de ${department} reflete o ritmo de execução planeado para o mandato, mantendo alinhamento com a média global da organização.`
      },

      // Evolução
      {
        find: 'Comparação com auditorias anteriores',
        replace: `Comparação com auditorias anteriores: O departamento apresenta uma evolução contínua com subida na taxa de cumprimento interno (${metrics.progressoInterno}%) e conclusão binária de ${metrics.binaryPercentage}%, com crescimento consistente face aos períodos transatos.`
      },
      {
        find: 'Dificuldades ultrapassadas',
        replace: 'Dificuldades ultrapassadas: Forte melhoria na conformidade documental, no alinhamento das diretrizes de Quality Management e na consolidação de evidências técnicas.'
      },
      {
        find: 'Áreas que exigem mais atenção no próximo ano',
        replace: `Áreas que exigem mais atenção no próximo microciclo: Priorização das áreas ${worstAreaResp.map((a) => a.name).join(', ')} e dos objetivos partilhados.`
      },
      {
        find: 'Áreas que se destacaram em evolução',
        replace: `Áreas que se destacaram em evolução: Excelente desempenho nas áreas ${bestAreaResp.map((a) => a.name).join(', ')}.`
      },
      {
        find: 'Nota Final (apreciação final do progresso feito ao longo do ano), podem ser usadas referências à Matriz E/I',
        replace: 'Nota Final: Apreciação global muito positiva, evidenciando compromisso da equipa, qualidade técnica nas entregas e base sólida para a reta final do mandato.'
      },

      // Matriz Esforço x Impacto (Preenchimento das Áreas-Chave)
      {
        find: 'Área-chave 1\n Área-chave 2\n Área-chave 3',
        replace: `${prioritaroChaves.slice(0, 3).map((c) => `• ${c.name}`).join('\n') || '• Entregáveis Críticos Imediatos'}`
      },

      // Conclusões e Recomendações
      {
        find: 'Identificação de oportunidades de melhorias por análise geral do relatório',
        replace: 'Identificação de oportunidades de melhoria: Revisão cuidada dos critérios de formatação e submissão atempada dos documentos nas pastas Consulta com atalhos corretos.'
      },
      {
        find: 'Principais conclusões (breve descrição do que foi auditado)',
        replace: `Principais conclusões: O departamento de ${department} demonstrou cooperação e progresso sustentado, com foco na consolidação de processos internos e entregas técnicas.`
      }
    ];

    // 7. Adjust SMART table row count and populate all submitted objectives
    if (smartTableStartIndex) {
      const tableStructuralReqs: any[] = [
        // Delete template placeholder rows 5, 4, 3, 2
        { deleteTableRow: { tableCellLocation: { tableStartLocation: { index: smartTableStartIndex }, rowIndex: 5 } } },
        { deleteTableRow: { tableCellLocation: { tableStartLocation: { index: smartTableStartIndex }, rowIndex: 4 } } },
        { deleteTableRow: { tableCellLocation: { tableStartLocation: { index: smartTableStartIndex }, rowIndex: 3 } } },
        { deleteTableRow: { tableCellLocation: { tableStartLocation: { index: smartTableStartIndex }, rowIndex: 2 } } }
      ];

      // If there are more than 1 submitted objectives, insert additional rows below row 1
      if (submittedObjs.length > 1) {
        for (let i = 1; i < submittedObjs.length; i++) {
          tableStructuralReqs.push({
            insertTableRow: {
              tableCellLocation: { tableStartLocation: { index: smartTableStartIndex }, rowIndex: 1 },
              insertBelow: true
            }
          });
        }
      }

      try {
        await fetch(`https://docs.googleapis.com/v1/documents/${newDocId}:batchUpdate`, {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
          body: JSON.stringify({ requests: tableStructuralReqs })
        });
      } catch (structErr) {
        console.warn('[GoogleDocsService] Table structural modification warning:', structErr);
      }
    }

    // 8. Row 1 replacement or empty state replacement
    if (submittedObjs.length > 0) {
      const firstObj = submittedObjs[0];
      const timeline1 = evaluateObjectiveTimeline(firstObj);
      const score1 = period === 'Q1' ? timeline1.q1Percentage : period === 'Q2' ? timeline1.q2Percentage : period === 'Q3' ? timeline1.q3Percentage : timeline1.finalPercentage;
      const aspects1 = synthesizeAspectsToHighlight(firstObj, period);
      const strat1 = synthesizeStrategies(firstObj, period, score1);

      replacements.push(
        { find: 'E.3.1.1.', replace: firstObj.id },
        { find: 'Auditoria e Análise Estratégica', replace: firstObj.title },
        { find: 'Avaliar o estado desse objetivo: o que é ou não verificado através dos documentos submetidos', replace: aspects1 },
        { find: 'O que podem fazer para melhorar. Isto se houver alguma margem de melhoria', replace: strat1 },
        { find: 'Apontamentos acerca da definição do objetivo (alterações na periodicidade, resultado-chave, responsáveis, etc.)', replace: ' ' },
        { find: 'Percentagem estado final (folha 0.3)', replace: `${score1}%` }
      );
    } else {
      replacements.push(
        { find: 'E.3.1.1.', replace: '-' },
        { find: 'Auditoria e Análise Estratégica', replace: 'Nenhum objetivo SMART submetido com evidências para este período.' },
        { find: 'Avaliar o estado desse objetivo: o que é ou não verificado através dos documentos submetidos', replace: '-' },
        { find: 'O que podem fazer para melhorar. Isto se houver alguma margem de melhoria', replace: '-' },
        { find: 'Apontamentos acerca da definição do objetivo (alterações na periodicidade, resultado-chave, responsáveis, etc.)', replace: ' ' },
        { find: 'Percentagem estado final (folha 0.3)', replace: '-' }
      );
    }

    // 9. Execute all global text replacements
    const replaceRequests = replacements.map((r) => ({
      replaceAllText: {
        containsText: {
          text: r.find,
          matchCase: false
        },
        replaceText: r.replace
      }
    }));

    try {
      await fetch(`https://docs.googleapis.com/v1/documents/${newDocId}:batchUpdate`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ requests: replaceRequests })
      });
    } catch (repErr) {
      console.warn('[GoogleDocsService] Text replacement warning:', repErr);
    }

    // 10. Inspect updated document to populate:
    //     A) SMART Table subsequent rows (Row 2, Row 3, ..., Row N)
    //     B) Section body paragraphs under Responsabilidade, Chave and Pilares
    try {
      const freshDocRes = await fetch(`https://docs.googleapis.com/v1/documents/${newDocId}`, {
        headers: { Authorization: `Bearer ${token}` }
      });
      if (freshDocRes.ok) {
        const freshDoc = await freshDocRes.json();
        const postReplaceBatchReqs: any[] = [];

        // --- Part A: Populate SMART table subsequent rows ---
        if (submittedObjs.length > 1) {
          let currentTable: any = null;
          for (const el of freshDoc.body?.content || []) {
            if (el.table && el.table.columns === 6) {
              currentTable = el;
              break;
            }
          }

          if (currentTable && currentTable.table?.tableRows) {
            for (let r = 1; r < submittedObjs.length; r++) {
              const obj = submittedObjs[r];
              const aspects = synthesizeAspectsToHighlight(obj, period);
              const timeline = evaluateObjectiveTimeline(obj);
              const score = period === 'Q1' ? timeline.q1Percentage : period === 'Q2' ? timeline.q2Percentage : period === 'Q3' ? timeline.q3Percentage : timeline.finalPercentage;
              const strat = synthesizeStrategies(obj, period, score);

              const rowObj = currentTable.table.tableRows[r + 1];
              if (rowObj && rowObj.tableCells) {
                const cellValues = [obj.id, obj.title, aspects, strat, ' ', `${score}%`];
                for (let c = 5; c >= 0; c--) {
                  const cell = rowObj.tableCells[c];
                  if (cell && typeof cell.startIndex === 'number') {
                    postReplaceBatchReqs.push({
                      insertText: {
                        location: { index: cell.startIndex + 1 },
                        text: cellValues[c]
                      }
                    });
                  }
                }
              }
            }
          }
        }

        // --- Part B: Populate body paragraphs under Responsabilidade, Chave and Pilares ---
        let sectionRespStart = 0;
        let sectionChaveStart = 0;
        let sectionPilaresStart = 0;
        let sectionEstatutoStart = 0;

        for (const el of freshDoc.body?.content || []) {
          if (el.paragraph) {
            const text = el.paragraph.elements?.map((e: any) => e.textRun?.content || '').join('') || '';
            if (text.includes('| Por Áreas de Responsabilidade')) sectionRespStart = el.endIndex;
            else if (text.includes('| Por Áreas Chave')) sectionChaveStart = el.endIndex;
            else if (text.includes('| Por Pilares')) sectionPilaresStart = el.endIndex;
            else if (text.includes('|  Estatuto Departamental')) sectionEstatutoStart = el.startIndex;
          }
        }

        const respAnalyseParas: any[] = [];
        const chaveAnalyseParas: any[] = [];
        const pilaresAnalyseParas: any[] = [];

        for (const el of freshDoc.body?.content || []) {
          if (el.paragraph && sectionRespStart && sectionChaveStart && el.startIndex >= sectionRespStart && el.endIndex <= sectionChaveStart) {
            const text = el.paragraph.elements?.map((e: any) => e.textRun?.content || '').join('').trim() || '';
            if (text.startsWith('Análise')) respAnalyseParas.push(el);
          }
          if (el.paragraph && sectionChaveStart && sectionPilaresStart && el.startIndex >= sectionChaveStart && el.endIndex <= sectionPilaresStart) {
            const text = el.paragraph.elements?.map((e: any) => e.textRun?.content || '').join('').trim() || '';
            if (text.startsWith('Análise')) chaveAnalyseParas.push(el);
          }
          if (el.paragraph && sectionPilaresStart && sectionEstatutoStart && el.startIndex >= sectionPilaresStart && el.endIndex <= sectionEstatutoStart) {
            const text = el.paragraph.elements?.map((e: any) => e.textRun?.content || '').join('').trim() || '';
            if (text.startsWith('Análise')) pilaresAnalyseParas.push(el);
          }
        }

        // Section replacements definition
        const sectionReplacements: Array<{ range: { startIndex: number; endIndex: number }; text: string }> = [];

        if (pilaresAnalyseParas.length >= 2) {
          sectionReplacements.push({
            range: { startIndex: pilaresAnalyseParas[1].startIndex, endIndex: pilaresAnalyseParas[1].endIndex - 1 },
            text: `[INSERIR GRÁFICO: Pilares > Avaliação Não Binária e Acumulativa]\n\nA avaliação não binária e acumulativa dos pilares evidencia que o pilar ${pilarList[pilarList.length - 1]?.name || 'Outros'} (${pilarList[pilarList.length - 1]?.cumulativePercentage || 0}% acumulativo, ${pilarList[pilarList.length - 1]?.nonBinaryAvg || 0}% a 100%) constitui a área com maior necessidade de reforço estratégico e acompanhamento no próximo microciclo.`
          });
        }
        if (pilaresAnalyseParas.length >= 1) {
          sectionReplacements.push({
            range: { startIndex: pilaresAnalyseParas[0].startIndex, endIndex: pilaresAnalyseParas[0].endIndex - 1 },
            text: `[INSERIR GRÁFICO: Pilares > Avaliação a 100%]\n\nNa análise por Pilares estratégicos a 100%, o pilar de maior destaque é ${pilarList[0]?.name || 'Geral'} (${pilarList[0]?.cumulativePercentage || 0}% acumulativo, ${pilarList[0]?.nonBinaryAvg || 0}% a 100%), seguido de ${pilarList[1]?.name || 'Estratégia'} (${pilarList[1]?.cumulativePercentage || 0}% acumulativo, ${pilarList[1]?.nonBinaryAvg || 0}% a 100%).`
          });
        }

        if (chaveAnalyseParas.length >= 2) {
          sectionReplacements.push({
            range: { startIndex: chaveAnalyseParas[1].startIndex, endIndex: chaveAnalyseParas[1].endIndex - 1 },
            text: `[INSERIR GRÁFICO: Áreas Chave > Avaliação Não Binária e Acumulativa]\n\nA avaliação acumulativa das Áreas Chave permite identificar os pontos críticos de priorização para o próximo microciclo. Recomenda-se foco acrescido e alocação estratégica de esforços nas seguintes áreas prioritárias: ${areaChaveList.slice(-2).map((a) => `${a.name} (${a.cumulativePercentage}% acumulativo, ${a.nonBinaryAvg}% a 100%)`).join(', ')}.`
          });
        }
        if (chaveAnalyseParas.length >= 1) {
          sectionReplacements.push({
            range: { startIndex: chaveAnalyseParas[0].startIndex, endIndex: chaveAnalyseParas[0].endIndex - 1 },
            text: `[INSERIR GRÁFICO: Áreas Chave > Avaliação a 100%]\n\nAo nível das Áreas Chave, sobressaem com maior taxa de cumprimento e consolidação no período: ${areaChaveList.slice(0, 3).map((a) => `${a.name} (${a.cumulativePercentage}% acumulativo, ${a.nonBinaryAvg}% a 100%)`).join(', ')}.`
          });
        }

        if (respAnalyseParas.length >= 2) {
          sectionReplacements.push({
            range: { startIndex: respAnalyseParas[1].startIndex, endIndex: respAnalyseParas[1].endIndex - 1 },
            text: `[INSERIR GRÁFICO: Áreas de Responsabilidade > Avaliação Não Binária e Acumulativa]\n\nA análise comparativa entre a avaliação binária e a avaliação não binária acumulativa evidencia o volume de trabalho em curso vs. o fecho documental pendente. As áreas ${bestAreaResp.map((a) => a.name).join(', ')} apresentam consolidação substancial de tarefas, enquanto nas áreas ${worstAreaResp.map((a) => a.name).join(', ')} a discrepância registada reflete entregas técnicas em execução que aguardam submissão e validação formal de evidências no próximo microciclo.`
          });
        }
        if (respAnalyseParas.length >= 1) {
          sectionReplacements.push({
            range: { startIndex: respAnalyseParas[0].startIndex, endIndex: respAnalyseParas[0].endIndex - 1 },
            text: `[INSERIR GRÁFICO: Áreas de Responsabilidade > Avaliação a 100%]\n\nPor análise da Avaliação a 100% por Áreas de Responsabilidade, destacam-se com maior maturidade e execução plena: ${bestAreaResp.map((a) => `${a.name} (${a.cumulativePercentage}% acumulativo, ${a.nonBinaryAvg}% a 100%)`).join(', ')}.\n\nCom menor taxa relativa de conclusão no presente ciclo, assinalam-se como áreas prioritárias de intervenção: ${worstAreaResp.map((a) => `${a.name} (${a.cumulativePercentage}% acumulativo, ${a.nonBinaryAvg}% a 100%)`).join(', ')}.`
          });
        }

        // Sort section replacements descending by range.startIndex
        sectionReplacements.sort((a, b) => b.range.startIndex - a.range.startIndex);

        for (const rep of sectionReplacements) {
          postReplaceBatchReqs.push(
            { deleteContentRange: { range: { startIndex: rep.range.startIndex, endIndex: rep.range.endIndex } } },
            { insertText: { location: { index: rep.range.startIndex }, text: rep.text } }
          );
        }

        if (postReplaceBatchReqs.length > 0) {
          // Sort all requests descending by start index / location index so they execute atomically without index shifting
          postReplaceBatchReqs.sort((a, b) => {
            const indexA = a.insertText?.location?.index ?? a.deleteContentRange?.range?.startIndex ?? 0;
            const indexB = b.insertText?.location?.index ?? b.deleteContentRange?.range?.startIndex ?? 0;
            return indexB - indexA;
          });

          await fetch(`https://docs.googleapis.com/v1/documents/${newDocId}:batchUpdate`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({ requests: postReplaceBatchReqs })
          });
        }
      }
    } catch (postErr) {
      console.warn('[GoogleDocsService] Post-replacement processing warning:', postErr);
    }

    const docUrl = `https://docs.google.com/document/d/${newDocId}/edit`;
    const pdfExportUrl = `https://docs.google.com/document/d/${newDocId}/export?format=pdf`;

    return {
      success: true,
      docId: newDocId,
      docUrl,
      pdfExportUrl,
      title,
      isConfigured: true,
      message: 'Relatório gerado, duplicado e preenchido com sucesso na Google Drive!'
    };
  } catch (err: any) {
    console.error('[GoogleDocsService] Unexpected error in Google Docs generation:', err);
    return {
      success: false,
      isConfigured: true,
      title,
      fallbackUrl: fallbackCopyUrl,
      message: `Erro na comunicação com a Google Drive: ${err?.message || err}`
    };
  }
}

/**
 * Fetches the binary PDF buffer for a Google Doc using Service Account credentials
 */
export async function fetchGoogleDocPdfBuffer(docId: string): Promise<Buffer | null> {
  try {
    const token = await getServiceAccountAccessToken();
    const headers: Record<string, string> = {};
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(`https://docs.google.com/document/d/${docId}/export?format=pdf`, {
      headers
    });

    if (!res.ok) {
      console.warn(`[GoogleDocsService] Failed to export PDF for doc ${docId}: HTTP ${res.status}`);
      return null;
    }

    const arrayBuffer = await res.arrayBuffer();
    return Buffer.from(arrayBuffer);
  } catch (err) {
    console.error(`[GoogleDocsService] Error exporting PDF for doc ${docId}:`, err);
    return null;
  }
}

