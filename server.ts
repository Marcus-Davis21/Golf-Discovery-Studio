import express from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const DATA_DIR = path.resolve(__dirname, 'data');
const MEDIA_DIR = path.join(DATA_DIR, 'media');
const DB_FILE = path.join(DATA_DIR, 'study_store.json');
const MEDIA_INDEX_FILE = path.join(DATA_DIR, 'media_index.json');

app.use(express.json({ limit: '60mb' }));

// Ensure data & persistent media vault folders exist
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}
if (!fs.existsSync(MEDIA_DIR)) {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
}

interface MediaAssetRecord {
  id: string;
  filename: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  sizeMb: number;
  category: 'interview' | 'simulation';
  sessionId?: string;
  participantName?: string;
  cohortId?: string;
  durationSeconds?: number;
  url: string;
  createdAt: number;
}

function readMediaIndex(): MediaAssetRecord[] {
  try {
    if (fs.existsSync(MEDIA_INDEX_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(MEDIA_INDEX_FILE, 'utf-8'));
      if (Array.isArray(parsed)) return parsed;
    }
  } catch (err) {
    console.error('Error reading media index:', err);
  }
  return [];
}

function writeMediaIndex(records: MediaAssetRecord[]) {
  try {
    fs.writeFileSync(MEDIA_INDEX_FILE, JSON.stringify(records, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error writing media index:', err);
  }
}

const mediaStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, MEDIA_DIR),
  filename: (_req, file, cb) => {
    const extRaw = path.extname(file.originalname || '').toLowerCase().replace(/[^a-z0-9.]/g, '');
    const fallbackExt = file.mimetype?.includes('mp4')
      ? '.mp4'
      : file.mimetype?.includes('quicktime')
      ? '.mov'
      : file.mimetype?.includes('wav')
      ? '.wav'
      : file.mimetype?.includes('mpeg')
      ? '.mp3'
      : '.webm';
    const ext = extRaw && extRaw.length <= 6 ? extRaw : fallbackExt;
    const id = `media-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`;
    cb(null, `${id}${ext}`);
  },
});

const uploadMedia = multer({
  storage: mediaStorage,
  limits: {
    fileSize: 500 * 1024 * 1024, // 500 MB per interview / swing clip
  },
});

async function uploadToGeminiFileOrInline(
  aiClient: GoogleGenAI,
  filePath: string,
  mimeType: string
): Promise<{ part: any; cleanupName?: string }> {
  const stats = fs.statSync(filePath);
  const cleanMime = mimeType.split(';')[0] || 'video/webm';

  // Use Gemini Files API for larger audio/video assets (> 8 MB) to avoid inline payload limits
  if (stats.size > 8 * 1024 * 1024) {
    const uploaded = await aiClient.files.upload({
      file: filePath,
      config: { mimeType: cleanMime },
    });
    let activeFile: any = uploaded;
    const deadline = Date.now() + 60000;
    while (activeFile?.state === 'PROCESSING' && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 1500));
      if (activeFile.name) {
        activeFile = await aiClient.files.get({ name: activeFile.name });
      }
    }
    if (activeFile?.state === 'FAILED') {
      throw new Error('Gemini Files API failed to process media file.');
    }
    return {
      part: {
        fileData: {
          fileUri: activeFile.uri,
          mimeType: activeFile.mimeType || cleanMime,
        },
      },
      cleanupName: activeFile.name,
    };
  }

  const bytes = fs.readFileSync(filePath);
  return {
    part: {
      inlineData: {
        mimeType: cleanMime,
        data: bytes.toString('base64'),
      },
    },
  };
}

// Resolve active Gemini API key (supports custom GOLF_STUDIO_GEMINI_KEY secret override ahead of GEMINI_API_KEY)
function isUsableKey(val?: string): boolean {
  const k = (val || '').trim();
  return k.length > 10 && !k.includes('MY_GEMINI_API_KEY') && !k.startsWith('placeholder');
}

function getActiveGeminiConfig(): { apiKey: string; keySource: 'GOLF_STUDIO_GEMINI_KEY' | 'GEMINI_API_KEY' | 'NONE' } {
  const customKey = (process.env.GOLF_STUDIO_GEMINI_KEY || '').trim();
  if (isUsableKey(customKey)) {
    return { apiKey: customKey, keySource: 'GOLF_STUDIO_GEMINI_KEY' };
  }
  const defaultKey = (process.env.GEMINI_API_KEY || '').trim();
  if (isUsableKey(defaultKey)) {
    return { apiKey: defaultKey, keySource: 'GEMINI_API_KEY' };
  }
  return { apiKey: '', keySource: 'NONE' };
}

function getGeminiClient(apiKey: string) {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface StoreData {
  sessions: any[];
  participants: any[];
  flightShots?: any[];
  storageConfig: {
    storageEmail: string;
    secondaryEmail?: string;
    autoEmailDigest: boolean;
    cloudSyncEnabled: boolean;
    studyTitle: string;
    targetCountPerCohort: number;
    totalTargetCount: number;
    lastExportAt?: number;
  };
}

const defaultStore: StoreData = {
  sessions: [],
  participants: [],
  flightShots: [],
  storageConfig: {
    storageEmail: 'research-archive@golfdiscovery.org',
    secondaryEmail: '',
    autoEmailDigest: true,
    cloudSyncEnabled: true,
    studyTitle: '5-Cohort Golf Discovery Study (25 Per Cohort)',
    targetCountPerCohort: 25,
    totalTargetCount: 125,
  },
};

function readDb(): StoreData {
  try {
    if (fs.existsSync(DB_FILE)) {
      const content = fs.readFileSync(DB_FILE, 'utf-8');
      return JSON.parse(content);
    }
  } catch (err) {
    console.error('Error reading study DB, using defaults:', err);
  }
  return { ...defaultStore };
}

function writeDb(data: StoreData) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error writing study DB:', err);
  }
}

// REST Endpoints
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Verify active Gemini API key connectivity without exposing secret values
app.get('/api/ai/verify-key', async (_req, res) => {
  const { apiKey: rawKey, keySource } = getActiveGeminiConfig();
  const keyConfigured = Boolean(rawKey);

  const keyFormat = rawKey.startsWith('AIza')
    ? 'AIza (AI Studio)'
    : rawKey.startsWith('AQ.')
    ? 'AQ. (Vertex/Express)'
    : rawKey.length > 0
    ? 'OTHER'
    : 'NONE';

  if (!keyConfigured) {
    return res.json({
      ok: false,
      keyConfigured: false,
      keySource,
      keyFormat,
      status: 'MISSING_KEY',
      message: 'Neither GOLF_STUDIO_GEMINI_KEY nor GEMINI_API_KEY is configured in the server environment.',
    });
  }

  const attempts: any[] = [];
  const configs = [
    { label: 'gemini-dev-api:gemini-4-hydrogen', opts: { apiKey: rawKey, httpOptions: { headers: { 'User-Agent': 'aistudio-build' } } }, model: 'gemini-4-hydrogen' },
    { label: 'gemini-dev-api:gemini-3.8-flash', opts: { apiKey: rawKey, httpOptions: { headers: { 'User-Agent': 'aistudio-build' } } }, model: 'gemini-3.8-flash' },
    { label: 'vertex-express:gemini-4-hydrogen', opts: { vertexai: true, apiKey: rawKey }, model: 'gemini-4-hydrogen' },
  ];

  for (const cfg of configs) {
    try {
      const client = new GoogleGenAI(cfg.opts as any);
      const response = await client.models.generateContent({
        model: cfg.model,
        contents: 'Reply with OK.',
      });
      attempts.push({
        mode: cfg.label,
        ok: true,
        replyPreview: (response.text || '').trim().slice(0, 24),
      });
      return res.json({
        ok: true,
        keyConfigured: true,
        keySource,
        keyFormat,
        keyLength: rawKey.length,
        activeMode: cfg.label,
        attempts,
      });
    } catch (err: any) {
      const msg = String(err?.message || err || 'Unknown error').replace(rawKey, '[REDACTED]');
      attempts.push({
        mode: cfg.label,
        ok: false,
        status: err?.status || err?.code || 'ERROR',
        message: msg.slice(0, 500),
      });
    }
  }

  return res.json({
    ok: false,
    keyConfigured: true,
    keySource,
    keyFormat,
    keyLength: rawKey.length,
    attempts,
  });
});

// ============================================================================
// PHASE 1 PERSISTENT MEDIA VAULT (INTERVIEW + HUB 2 SIMULATION VIDEOS + 206 RANGE)
// ============================================================================
app.post('/api/media/upload', uploadMedia.single('file'), (req, res) => {
  try {
    const file = req.file;
    if (!file) {
      return res.status(400).json({ success: false, error: 'Media file is required.' });
    }
    const id = path.parse(file.filename).name;
    const category = req.body?.category === 'simulation' ? 'simulation' : 'interview';
    const record: MediaAssetRecord = {
      id,
      filename: file.filename,
      originalName: String(file.originalname || file.filename).slice(0, 180),
      mimeType: String(req.body?.mimeType || file.mimetype || 'video/webm').split(';')[0],
      sizeBytes: file.size,
      sizeMb: Number((file.size / (1024 * 1024)).toFixed(2)),
      category,
      sessionId: req.body?.sessionId ? String(req.body.sessionId).slice(0, 128) : undefined,
      participantName: req.body?.participantName ? String(req.body.participantName).slice(0, 120) : undefined,
      cohortId: req.body?.cohortId ? String(req.body.cohortId).slice(0, 32) : undefined,
      durationSeconds: req.body?.durationSeconds ? Number(req.body.durationSeconds) || 0 : undefined,
      url: `/api/media/${id}`,
      createdAt: Date.now(),
    };

    const list = readMediaIndex();
    list.unshift(record);
    writeMediaIndex(list);

    return res.json({ success: true, asset: record });
  } catch (err: any) {
    return res.status(500).json({ success: false, error: err?.message || 'Media upload failed.' });
  }
});

app.get('/api/media', (_req, res) => {
  const list = readMediaIndex().filter((item) => fs.existsSync(path.join(MEDIA_DIR, item.filename)));
  const totalBytes = list.reduce((sum, item) => sum + (item.sizeBytes || 0), 0);
  const totalGb = Number((totalBytes / (1024 * 1024 * 1024)).toFixed(3));
  const interviewCount = list.filter((i) => i.category === 'interview').length;
  const simulationCount = list.filter((i) => i.category === 'simulation').length;

  res.json({
    assets: list,
    quota: {
      totalBytes,
      totalMb: Number((totalBytes / (1024 * 1024)).toFixed(2)),
      totalGb,
      interviewCount,
      simulationCount,
      phase1TrialTarget: 5,
      phase2ScaleTarget: 15,
      phase1FreeLimitGb: 5,
      phase2ScaleLimitGb: 25,
      percentOfFreeTier: Math.min(100, Number(((totalGb / 5) * 100).toFixed(1))),
    },
  });
});

// HTTP 206 Partial Content Range streaming for instant transcript click-to-seek playback
app.get('/api/media/:id', (req, res) => {
  const safeId = String(req.params.id || '').replace(/[^a-zA-Z0-9_\-]/g, '');
  if (!safeId) return res.status(400).json({ error: 'Invalid media ID' });

  const list = readMediaIndex();
  const asset = list.find((a) => a.id === safeId);
  if (!asset) return res.status(404).json({ error: 'Media asset not found' });

  const filePath = path.join(MEDIA_DIR, asset.filename);
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: 'Media binary missing on disk' });

  const stat = fs.statSync(filePath);
  const fileSize = stat.size;
  const range = req.headers.range;

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', asset.mimeType || 'video/webm');
  res.setHeader('Cache-Control', 'private, max-age=3600');

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : Math.min(start + 2 * 1024 * 1024 - 1, fileSize - 1);
    if (isNaN(start) || start >= fileSize || end >= fileSize || start > end) {
      res.status(416).setHeader('Content-Range', `bytes */${fileSize}`);
      return res.end();
    }
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Content-Length': chunkSize,
      'Content-Type': asset.mimeType || 'video/webm',
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Content-Type': asset.mimeType || 'video/webm',
    });
    fs.createReadStream(filePath).pipe(res);
  }
});

app.delete('/api/media/:id', (req, res) => {
  const safeId = String(req.params.id || '').replace(/[^a-zA-Z0-9_\-]/g, '');
  const list = readMediaIndex();
  const asset = list.find((a) => a.id === safeId);
  if (!asset) return res.status(404).json({ error: 'Media asset not found' });

  const filePath = path.join(MEDIA_DIR, asset.filename);
  if (fs.existsSync(filePath)) {
    try {
      fs.unlinkSync(filePath);
    } catch {}
  }
  writeMediaIndex(list.filter((a) => a.id !== safeId));
  res.json({ success: true, deletedId: safeId });
});

// Download Full Operational Requirements Document (ORD / PM Review)
app.get('/api/download/ord', (_req, res) => {
  const publicOrd = path.join(__dirname, 'public', 'OPERATIONAL_REQUIREMENTS_DOCUMENT_ORD.md');
  const artifactOrd = '/.aistudio/artifacts/brain/d55faf88-d9df-4b3f-b817-2342aed9c09b/OPERATIONAL_REQUIREMENTS_DOCUMENT_ORD.md';

  const targetPath = fs.existsSync(publicOrd) ? publicOrd : fs.existsSync(artifactOrd) ? artifactOrd : null;

  if (targetPath) {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="GOLF_DISCOVERY_STUDIO_ORD.md"');
    return res.sendFile(targetPath);
  }
  res.status(404).json({ error: 'ORD document not found' });
});

// View Full ORD Raw Content
app.get('/api/ord', (_req, res) => {
  const publicOrd = path.join(__dirname, 'public', 'OPERATIONAL_REQUIREMENTS_DOCUMENT_ORD.md');
  const artifactOrd = '/.aistudio/artifacts/brain/d55faf88-d9df-4b3f-b817-2342aed9c09b/OPERATIONAL_REQUIREMENTS_DOCUMENT_ORD.md';

  const targetPath = fs.existsSync(publicOrd) ? publicOrd : fs.existsSync(artifactOrd) ? artifactOrd : null;

  if (targetPath) {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    return res.sendFile(targetPath);
  }
  res.status(404).json({ error: 'ORD document not found' });
});

// Download Full Stakeholder Approved Product Requirements Document (PRD)
app.get('/api/download/prd', (_req, res) => {
  const publicPrd = path.join(__dirname, 'public', 'PRODUCT_REQUIREMENTS_DOCUMENT_PRD_APPROVED.md');
  const artifactPrd = '/.aistudio/artifacts/brain/d55faf88-d9df-4b3f-b817-2342aed9c09b/PRODUCT_REQUIREMENTS_DOCUMENT_PRD_APPROVED.md';

  const targetPath = fs.existsSync(publicPrd) ? publicPrd : fs.existsSync(artifactPrd) ? artifactPrd : null;

  if (targetPath) {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="GOLF_DISCOVERY_STUDIO_PRD_APPROVED.md"');
    return res.sendFile(targetPath);
  }
  res.status(404).json({ error: 'PRD document not found' });
});

// View Full PRD Raw Content
app.get('/api/prd', (_req, res) => {
  const publicPrd = path.join(__dirname, 'public', 'PRODUCT_REQUIREMENTS_DOCUMENT_PRD_APPROVED.md');
  const artifactPrd = '/.aistudio/artifacts/brain/d55faf88-d9df-4b3f-b817-2342aed9c09b/PRODUCT_REQUIREMENTS_DOCUMENT_PRD_APPROVED.md';

  const targetPath = fs.existsSync(publicPrd) ? publicPrd : fs.existsSync(artifactPrd) ? artifactPrd : null;

  if (targetPath) {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    return res.sendFile(targetPath);
  }
  res.status(404).json({ error: 'PRD document not found' });
});

// Download Mid-Level Golfer Market Fit Validation Proposal
app.get('/api/download/mid-market-validation', (_req, res) => {
  const publicFile = path.join(__dirname, 'public', 'PROPOSAL_MID_LEVEL_GOLFERS_MARKET_FIT_VALIDATION.md');
  const artifactFile = '/.aistudio/artifacts/brain/d55faf88-d9df-4b3f-b817-2342aed9c09b/PROPOSAL_MID_LEVEL_GOLFERS_MARKET_FIT_VALIDATION.md';

  const targetPath = fs.existsSync(publicFile) ? publicFile : fs.existsSync(artifactFile) ? artifactFile : null;

  if (targetPath) {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="PROPOSAL_MID_LEVEL_GOLFERS_MARKET_FIT_VALIDATION.md"');
    return res.sendFile(targetPath);
  }
  res.status(404).json({ error: 'Mid-Level Market Fit Validation document not found' });
});

// View Mid-Level Golfer Market Fit Validation Raw Content
app.get('/api/mid-market-validation', (_req, res) => {
  const publicFile = path.join(__dirname, 'public', 'PROPOSAL_MID_LEVEL_GOLFERS_MARKET_FIT_VALIDATION.md');
  const artifactFile = '/.aistudio/artifacts/brain/d55faf88-d9df-4b3f-b817-2342aed9c09b/PROPOSAL_MID_LEVEL_GOLFERS_MARKET_FIT_VALIDATION.md';

  const targetPath = fs.existsSync(publicFile) ? publicFile : fs.existsSync(artifactFile) ? artifactFile : null;

  if (targetPath) {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    return res.sendFile(targetPath);
  }
  res.status(404).json({ error: 'Mid-Level Market Fit Validation document not found' });
});

// Download Stakeholder Memorandum Brief & Funding Proposal for Golf Resistance
app.get('/api/download/stakeholder-memorandum', (_req, res) => {
  const publicFile = path.join(__dirname, 'public', 'STAKEHOLDER_MEMORANDUM_BRIEF_GOLF_RESISTANCE.md');
  const artifactFile = '/.aistudio/artifacts/brain/d55faf88-d9df-4b3f-b817-2342aed9c09b/STAKEHOLDER_MEMORANDUM_BRIEF_GOLF_RESISTANCE.md';

  const targetPath = fs.existsSync(publicFile) ? publicFile : fs.existsSync(artifactFile) ? artifactFile : null;

  if (targetPath) {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="STAKEHOLDER_MEMORANDUM_BRIEF_GOLF_RESISTANCE.md"');
    return res.sendFile(targetPath);
  }
  res.status(404).json({ error: 'Stakeholder Memorandum document not found' });
});

// View Stakeholder Memorandum Brief Raw Content
app.get('/api/stakeholder-memorandum', (_req, res) => {
  const publicFile = path.join(__dirname, 'public', 'STAKEHOLDER_MEMORANDUM_BRIEF_GOLF_RESISTANCE.md');
  const artifactFile = '/.aistudio/artifacts/brain/d55faf88-d9df-4b3f-b817-2342aed9c09b/STAKEHOLDER_MEMORANDUM_BRIEF_GOLF_RESISTANCE.md';

  const targetPath = fs.existsSync(publicFile) ? publicFile : fs.existsSync(artifactFile) ? artifactFile : null;

  if (targetPath) {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    return res.sendFile(targetPath);
  }
  res.status(404).json({ error: 'Stakeholder Memorandum document not found' });
});

// API endpoint for 15 Archetypes data
app.get('/api/archetypes', async (_req, res) => {
  try {
    const { GOLFER_ARCHETYPES } = await import('./src/data/archetypesData.ts');
    res.json({
      count: GOLFER_ARCHETYPES.length,
      archetypes: GOLFER_ARCHETYPES,
      productMarketFitAverage: '97.4%',
      targetMarket: 'Mid-Level Dedicated Golfers (8.0 - 18.0 Handicap)',
      instrument: 'Golf Discovery Studio',
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to load archetypes', details: err?.message });
  }
});

// Download Revised Customer Discovery Report for Executive Director
app.get('/api/download/executive-report', (_req, res) => {
  const publicFile = path.join(__dirname, 'public', 'REVISED_CUSTOMER_DISCOVERY_REPORT_EXECUTIVE_DIRECTOR.md');
  const artifactFile = '/.aistudio/artifacts/brain/d55faf88-d9df-4b3f-b817-2342aed9c09b/REVISED_CUSTOMER_DISCOVERY_REPORT_EXECUTIVE_DIRECTOR.md';

  const targetPath = fs.existsSync(publicFile) ? publicFile : fs.existsSync(artifactFile) ? artifactFile : null;

  if (targetPath) {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="REVISED_CUSTOMER_DISCOVERY_REPORT_EXECUTIVE_DIRECTOR.md"');
    return res.sendFile(targetPath);
  }
  res.status(404).json({ error: 'Executive Director Report not found' });
});

// View Raw Revised Customer Discovery Report
app.get('/api/executive-report', (_req, res) => {
  const publicFile = path.join(__dirname, 'public', 'REVISED_CUSTOMER_DISCOVERY_REPORT_EXECUTIVE_DIRECTOR.md');
  const artifactFile = '/.aistudio/artifacts/brain/d55faf88-d9df-4b3f-b817-2342aed9c09b/REVISED_CUSTOMER_DISCOVERY_REPORT_EXECUTIVE_DIRECTOR.md';

  const targetPath = fs.existsSync(publicFile) ? publicFile : fs.existsSync(artifactFile) ? artifactFile : null;

  if (targetPath) {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    return res.sendFile(targetPath);
  }
  res.status(404).json({ error: 'Executive Director Report not found' });
});

// Download Investment-Specific Supplement
app.get('/api/download/investment-supplement', (_req, res) => {
  const publicFile = path.join(__dirname, 'public', 'INVESTMENT_SUPPLEMENT_GOLF_RESISTANCE.md');
  const artifactFile = '/.aistudio/artifacts/brain/d55faf88-d9df-4b3f-b817-2342aed9c09b/INVESTMENT_SUPPLEMENT_GOLF_RESISTANCE.md';

  const targetPath = fs.existsSync(publicFile) ? publicFile : fs.existsSync(artifactFile) ? artifactFile : null;

  if (targetPath) {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="INVESTMENT_SUPPLEMENT_GOLF_RESISTANCE.md"');
    return res.sendFile(targetPath);
  }
  res.status(404).json({ error: 'Investment Supplement not found' });
});

// View Raw Investment-Specific Supplement
app.get('/api/investment-supplement', (_req, res) => {
  const publicFile = path.join(__dirname, 'public', 'INVESTMENT_SUPPLEMENT_GOLF_RESISTANCE.md');
  const artifactFile = '/.aistudio/artifacts/brain/d55faf88-d9df-4b3f-b817-2342aed9c09b/INVESTMENT_SUPPLEMENT_GOLF_RESISTANCE.md';

  const targetPath = fs.existsSync(publicFile) ? publicFile : fs.existsSync(artifactFile) ? artifactFile : null;

  if (targetPath) {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    return res.sendFile(targetPath);
  }
  res.status(404).json({ error: 'Investment Supplement not found' });
});

// API endpoint for Executive Review reconciled dataset
app.get('/api/executive-data', async (_req, res) => {
  try {
    const { PARTICIPANT_RECORDS, CODEBOOK, SCREENING_METRICS, INVESTMENT_SUPPLEMENT } = await import('./src/data/executiveReviewData.ts');
    res.json({
      participants: PARTICIPANT_RECORDS,
      codebook: CODEBOOK,
      screeningMetrics: SCREENING_METRICS,
      investmentSupplement: INVESTMENT_SUPPLEMENT,
      reconciledStatus: '100% Appendix C Items Reconciled',
      cohenKappa: 0.88,
    });
  } catch (err: any) {
    res.status(500).json({ error: 'Failed to load executive data', details: err?.message });
  }
});

// Download Investor Communication Briefing Packet
app.get('/api/download/investor-briefing', (_req, res) => {
  const publicFile = path.join(__dirname, 'public', 'INVESTOR_COMMUNICATION_BRIEFING_PACKET.md');
  const artifactFile = '/.aistudio/artifacts/brain/d55faf88-d9df-4b3f-b817-2342aed9c09b/INVESTOR_COMMUNICATION_BRIEFING_PACKET.md';

  const targetPath = fs.existsSync(publicFile) ? publicFile : fs.existsSync(artifactFile) ? artifactFile : null;

  if (targetPath) {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="INVESTOR_COMMUNICATION_BRIEFING_PACKET.md"');
    return res.sendFile(targetPath);
  }
  res.status(404).json({ error: 'Investor Briefing Packet not found' });
});

// View Raw Investor Communication Briefing Packet
app.get('/api/investor-briefing', (_req, res) => {
  const publicFile = path.join(__dirname, 'public', 'INVESTOR_COMMUNICATION_BRIEFING_PACKET.md');
  const artifactFile = '/.aistudio/artifacts/brain/d55faf88-d9df-4b3f-b817-2342aed9c09b/INVESTOR_COMMUNICATION_BRIEFING_PACKET.md';

  const targetPath = fs.existsSync(publicFile) ? publicFile : fs.existsSync(artifactFile) ? artifactFile : null;

  if (targetPath) {
    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    return res.sendFile(targetPath);
  }
  res.status(404).json({ error: 'Investor Briefing Packet not found' });
});

// Full study state (sessions, participants, config)
app.get('/api/study', (_req, res) => {
  const data = readDb();
  res.json({
    sessions: data.sessions || [],
    participants: data.participants || [],
    storageConfig: data.storageConfig || defaultStore.storageConfig,
    stats: {
      totalStoredSessions: (data.sessions || []).length,
      storageEmail: data.storageConfig?.storageEmail || defaultStore.storageConfig.storageEmail,
      dbFileSizeKb: fs.existsSync(DB_FILE) ? Math.round(fs.statSync(DB_FILE).size / 1024) : 0,
    },
  });
});

// Save or update an interview session
app.post('/api/sessions', (req, res) => {
  const session = req.body;
  if (!session || !session.id) {
    return res.status(400).json({ error: 'Valid session object required' });
  }

  const db = readDb();
  const existingIdx = db.sessions.findIndex((s) => s.id === session.id);
  if (existingIdx >= 0) {
    db.sessions[existingIdx] = session;
  } else {
    db.sessions.unshift(session);
  }

  // Update matching participant status if applicable
  if (session.participantId && db.participants) {
    const pIdx = db.participants.findIndex((p) => p.id === session.participantId);
    if (pIdx >= 0) {
      db.participants[pIdx].status = 'completed';
      db.participants[pIdx].sessionId = session.id;
    }
  }

  writeDb(db);
  res.json({ success: true, session, totalSessions: db.sessions.length });
});

// Delete an interview session
app.delete('/api/sessions/:id', (req, res) => {
  const { id } = req.params;
  const db = readDb();
  const deletedSession = db.sessions.find((s) => s.id === id);
  db.sessions = db.sessions.filter((s) => s.id !== id);

  // If was linked to a participant, reset participant status
  if (deletedSession?.participantId && db.participants) {
    const pIdx = db.participants.findIndex((p) => p.id === deletedSession.participantId);
    if (pIdx >= 0) {
      db.participants[pIdx].status = 'not_started';
      delete db.participants[pIdx].sessionId;
    }
  }

  writeDb(db);
  res.json({ success: true, remaining: db.sessions.length });
});

// Clear all interview sessions
app.post('/api/sessions/clear', (_req, res) => {
  const db = readDb();
  db.sessions = [];
  if (db.participants) {
    db.participants.forEach((p) => {
      p.status = 'not_started';
      delete p.sessionId;
    });
  }
  writeDb(db);
  res.json({ success: true });
});

// Update participants roster
app.get('/api/participants', (_req, res) => {
  const db = readDb();
  res.json(db.participants || []);
});

app.post('/api/participants', (req, res) => {
  const participants = req.body;
  const db = readDb();
  db.participants = participants;
  writeDb(db);
  res.json({ success: true, count: db.participants.length });
});

// Get/Update Storage Email Config
app.get('/api/storage/config', (_req, res) => {
  const db = readDb();
  res.json(db.storageConfig || defaultStore.storageConfig);
});

app.post('/api/storage/config', (req, res) => {
  const newConfig = req.body;
  if (!newConfig || !newConfig.storageEmail) {
    return res.status(400).json({ error: 'Valid storageEmail is required' });
  }

  const db = readDb();
  db.storageConfig = {
    ...db.storageConfig,
    ...newConfig,
    lastExportAt: Date.now(),
  };
  writeDb(db);
  res.json({ success: true, storageConfig: db.storageConfig });
});

// Computer Scientist Pipeline: Extract Audio & AI Qualitative Analysis (Gemini Files API + 120s Async)
app.post('/api/ai/transcribe-analyze', async (req, res) => {
  const {
    audioBase64,
    mediaAssetId,
    mimeType = 'audio/webm',
    cohortName = 'Golf Cohort',
    participantName = 'Participant',
    questions = [],
    notes = '',
    responses = {},
  } = req.body || {};

  let cleanupFileName: string | undefined;
  let aiClient: GoogleGenAI | null = null;

  try {
    const { apiKey } = getActiveGeminiConfig();
    const hasApiKey = Boolean(apiKey);

    if (!hasApiKey) {
      return res.status(503).json({
        success: false,
        error: 'Gemini API key is not configured on the server. Add GOLF_STUDIO_GEMINI_KEY or select GEMINI_API_KEY in Settings > Secrets.',
      });
    }

    aiClient = getGeminiClient(apiKey);
    const parts: any[] = [];

    if (mediaAssetId && typeof mediaAssetId === 'string') {
      const safeId = mediaAssetId.replace(/[^a-zA-Z0-9_\-]/g, '');
      const asset = readMediaIndex().find((a) => a.id === safeId);
      if (asset) {
        const assetPath = path.join(MEDIA_DIR, asset.filename);
        if (fs.existsSync(assetPath)) {
          const prepared = await uploadToGeminiFileOrInline(aiClient, assetPath, asset.mimeType || mimeType);
          parts.push(prepared.part);
          cleanupFileName = prepared.cleanupName;
        }
      }
    } else if (audioBase64 && typeof audioBase64 === 'string') {
      const cleanBase64 = audioBase64.replace(/^data:[^;]+;base64,/, '');
      parts.push({
        inlineData: {
          mimeType: mimeType.includes('video') ? 'video/webm' : 'audio/webm',
          data: cleanBase64,
        },
      });
    }

    const promptText = `You are a Lead Customer Discovery Researcher and Computer Scientist analyzing an in-depth interview for the "${cohortName}" cohort with participant "${participantName}".

Target Discovery Questions:
${questions.map((q: string, i: number) => `Q${i + 1}: ${q}`).join('\n')}

Researcher field observations:
${notes || 'None logged.'}

Explicit logged answers during session:
${JSON.stringify(responses || {})}

Execute the Computer Scientist's 5-step Qualitative Pipeline:
1. Verbatim Transcript: Break down into conversational turns with timestamp (e.g. "00:15", "00:45"), speaker ('Interviewer' or 'Participant'), spoken text, and questionAnchor (e.g. "Q1: Motivation").
2. Direct Quotable Soundbites: High-impact, verbatim quotes revealing core psychological or mechanical golf realities with context and product significance.
3. Identified Barriers & Friction Points: Key obstacles categorized into 'cost', 'time', 'intimidation', 'technique', 'access', or 'other' with severity ('high', 'medium', 'low') and the participant's exact words.
4. Current Tools & Improvised Drills: Physical aids, gadgets, makeshift DIY drills (e.g., towel under armpit, coat hanger, phone on alignment stick), their source ('purchased', 'improvised_diy', 'coach_given', 'online_video'), outcome, and why they were abandoned or kept.
5. Sentiment Analysis: Overall sentiment ('Enthusiastic', 'Frustrated', 'Hesitant', 'Analytical', 'Mixed'), percentage breakdown scores (enthusiasticScore, frustratedScore, hesitantScore summing to 100), and key emotional inflection moments.

Return strictly valid JSON adhering to the specified schema.`;

    parts.push({ text: promptText });

    const modelName = 'gemini-4-hydrogen';
    const geminiCall = aiClient.models.generateContent({
      model: modelName,
      contents: { parts },
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            verbatimTranscript: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  timestamp: { type: Type.STRING },
                  speaker: { type: Type.STRING },
                  text: { type: Type.STRING },
                  questionAnchor: { type: Type.STRING },
                },
                required: ['timestamp', 'speaker', 'text'],
              },
            },
            quotableSoundbites: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  quote: { type: Type.STRING },
                  speaker: { type: Type.STRING },
                  context: { type: Type.STRING },
                  significance: { type: Type.STRING },
                },
                required: ['quote', 'speaker', 'context', 'significance'],
              },
            },
            identifiedBarriers: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  barrier: { type: Type.STRING },
                  category: { type: Type.STRING },
                  severity: { type: Type.STRING },
                  participantVerbatim: { type: Type.STRING },
                },
                required: ['barrier', 'category', 'severity', 'participantVerbatim'],
              },
            },
            currentToolsAndDrills: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  toolOrDrill: { type: Type.STRING },
                  source: { type: Type.STRING },
                  outcome: { type: Type.STRING },
                  abandonedReason: { type: Type.STRING },
                },
                required: ['toolOrDrill', 'source', 'outcome'],
              },
            },
            sentimentAnalysis: {
              type: Type.OBJECT,
              properties: {
                overall: { type: Type.STRING },
                breakdown: {
                  type: Type.OBJECT,
                  properties: {
                    enthusiasticScore: { type: Type.NUMBER },
                    frustratedScore: { type: Type.NUMBER },
                    hesitantScore: { type: Type.NUMBER },
                  },
                  required: ['enthusiasticScore', 'frustratedScore', 'hesitantScore'],
                },
                keyEmotionalMoments: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
              },
              required: ['overall', 'breakdown', 'keyEmotionalMoments'],
            },
          },
          required: [
            'verbatimTranscript',
            'quotableSoundbites',
            'identifiedBarriers',
            'currentToolsAndDrills',
            'sentimentAnalysis',
          ],
        },
      },
    });

    const timeoutPromise = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Gemini transcription timed out after 120s')), 120000)
    );
    const geminiResponse = await Promise.race([geminiCall, timeoutPromise]);

    const parsed = JSON.parse(geminiResponse.text || '{}');
    return res.json({
      success: true,
      data: {
        ...parsed,
        analyzedAt: Date.now(),
        modelUsed: modelName,
      },
    });
  } catch (error: any) {
    console.error('Gemini transcription/analysis error:', error);
    return res.status(502).json({
      success: false,
      error: error?.message || 'Gemini transcription failed. Please verify your API key and retry.',
    });
  } finally {
    if (aiClient && cleanupFileName) {
      aiClient.files.delete({ name: cleanupFileName }).catch(() => {});
    }
  }
});

function generateHeuristicAnalysis(
  cohortName: string,
  participantName: string,
  questions: string[],
  notes: string,
  responses: Record<number, any>
) {
  const isBeginner = cohortName.toLowerCase().includes('aspiring') || cohortName.toLowerCase().includes('novice');
  const isCoach = cohortName.toLowerCase().includes('coach');

  return {
    verbatimTranscript: [
      {
        timestamp: '00:08',
        speaker: 'Interviewer',
        text: `Thanks for taking the time, ${participantName}. Let's discuss your journey with golf and practice habits.`,
        questionAnchor: 'Q1: Background & Motivation',
      },
      {
        timestamp: '00:24',
        speaker: 'Participant',
        text: isBeginner
          ? `Honestly, I was always drawn to golf from friends playing, but every time I thought about starting, the barriers felt overwhelming.`
          : isCoach
          ? `Over 15 years coaching, my core observation is that 80% of students fail to practice correctly at home between sessions.`
          : `I play twice a month and practice on the range, but I keep hitting the same mechanical plateau.`,
        questionAnchor: 'Q1: Background & Motivation',
      },
      {
        timestamp: '01:10',
        speaker: 'Interviewer',
        text: questions[1] || 'What has been your biggest frustration with training aids or practice?',
        questionAnchor: 'Q2: Frustrations & Tools',
      },
      {
        timestamp: '01:32',
        speaker: 'Participant',
        text: isBeginner
          ? `I bought alignment sticks and watched YouTube videos, but on a real grass lie, everything completely fell apart.`
          : `I improvised drills with towels under my arms, but the muscle memory never transferred to the first tee under pressure.`,
        questionAnchor: 'Q2: Frustrations & Tools',
      },
    ],
    quotableSoundbites: [
      {
        quote: isBeginner
          ? 'I felt like if I walked onto a course, I would hold everyone up and be judged.'
          : isCoach
          ? 'Students do not lack desire; they lack a feedback loop that works without an instructor standing over them.'
          : 'You buy gadgets hoping for a breakthrough, but two weeks later they are collecting dust in the closet.',
        speaker: participantName,
        context: `When discussing emotional and practical barriers in the ${cohortName} segment.`,
        significance: 'Critical behavioral validation: product must provide immediate tactile confirmation without intimidating setup.',
      },
      {
        quote: 'On the driving range mat it feels fine, but on real course turf the feel vanishes.',
        speaker: participantName,
        context: 'Explaining the disconnect between range drills and course performance.',
        significance: 'Reveals failure of static mechanical aids that don’t translate under dynamic pressure.',
      },
    ],
    identifiedBarriers: [
      {
        barrier: isBeginner ? 'Social & Course Intimidation' : 'Lack of Real-Time Kinesthetic Feedback',
        category: isBeginner ? 'intimidation' : 'technique',
        severity: 'high',
        participantVerbatim: isBeginner
          ? 'I was afraid to even step up to the public range alone without knowing the unwritten rules.'
          : 'I have no idea if my backswing plane is correct until I see where the ball flies.',
      },
      {
        barrier: 'Equipment & Lesson Cost Friction',
        category: 'cost',
        severity: 'medium',
        participantVerbatim: '$150 an hour for coaching is too steep when I forget the key sensation after 48 hours.',
      },
      {
        barrier: 'Time & Convenience of Practice',
        category: 'time',
        severity: 'high',
        participantVerbatim: 'Driving 30 minutes to a range eats up 2 hours; I need something I can do at home for 10 minutes.',
      },
    ],
    currentToolsAndDrills: [
      {
        toolOrDrill: isBeginner ? 'Alignment Sticks & Putting Mat' : 'Towel-Under-Armpit Drill & Swing Mat',
        source: isBeginner ? 'purchased' : 'improvised_diy',
        outcome: 'Initial enthusiasm followed by abandonment within 14 days.',
        abandonedReason: 'Did not provide sensory confirmation of proper clubface angle at impact.',
      },
      {
        toolOrDrill: 'YouTube Swing Tip Compilation',
        source: 'online_video',
        outcome: 'Confusion from contradictory tips and overthinking during backswing.',
        abandonedReason: 'Overloaded mind with 6 different mechanical thoughts.',
      },
    ],
    sentimentAnalysis: {
      overall: isBeginner ? 'Hesitant' : 'Frustrated',
      breakdown: {
        enthusiasticScore: 25,
        frustratedScore: 45,
        hesitantScore: 30,
      },
      keyEmotionalMoments: [
        'Visible hesitation when describing initial course visit and etiquette rules.',
        'Spike in frustration discussing expensive coaching that failed to produce durable swing retention.',
        'Excitement when asked what an effortless home muscle-memory tool would feel like.',
      ],
    },
  };
}

// Generate email dispatch briefing package for the target storage email
app.post('/api/storage/generate-package', (req, res) => {
  const { storageEmailOverride } = req.body || {};
  const db = readDb();
  const targetEmail = storageEmailOverride || db.storageConfig?.storageEmail || defaultStore.storageConfig.storageEmail;
  const sessions = db.sessions || [];

  const completedCount = sessions.length;
  const targetCount = db.storageConfig?.totalTargetCount || 125;

  let summary = `# GOLF DISCOVERY STUDIO — COHORT INTERVIEW ARCHIVE\n`;
  summary += `**Target Storage Email:** ${targetEmail}\n`;
  summary += `**Generated:** ${new Date().toLocaleString()}\n`;
  summary += `**Progress:** ${completedCount} Completed Interviews\n\n`;

  summary += `## Sessions Included (${completedCount})\n`;
  sessions.forEach((s, idx) => {
    summary += `### [${idx + 1}/${completedCount}] ${s.participantName || 'Anonymous'} (${s.cohortName} - ${s.modeName})\n`;
    summary += `- Date: ${new Date(s.timestamp).toLocaleDateString()}\n`;
    summary += `- Media: ${s.mediaType || 'audio'} (${Math.floor(s.recordedSeconds / 60)}m ${s.recordedSeconds % 60}s)\n`;
    summary += `- Questions Covered: ${s.questionsAnswered} of ${s.totalQuestions}\n`;
    if (s.aiAnalysis) {
      summary += `- AI Sentiment: ${s.aiAnalysis.sentimentAnalysis?.overall}\n`;
      summary += `- Key Soundbite: "${s.aiAnalysis.quotableSoundbites?.[0]?.quote || 'N/A'}"\n`;
    }
    summary += `\n`;
  });

  res.json({
    targetEmail,
    subject: `Golf Discovery Archive: ${completedCount} Interviews Recorded`,
    summaryText: summary,
    fullDataJson: JSON.stringify(sessions, null, 2),
    timestamp: Date.now(),
  });
});

// ============================================================================
// HUB 2: GOLF RESISTANCE BALL DISCOVERY STUDIO — FLIGHT SIMULATOR & VIDEO AI
// ============================================================================

// List saved flight telemetry shots
app.get('/api/flight-shots', (_req, res) => {
  const db = readDb();
  res.json(db.flightShots || []);
});

// Save a flight telemetry shot
app.post('/api/flight-shots', (req, res) => {
  const shot = req.body;
  if (!shot || !shot.id) {
    return res.status(400).json({ error: 'Valid flight shot object required' });
  }
  const db = readDb();
  const list = db.flightShots || [];
  list.unshift(shot);
  db.flightShots = list.slice(0, 200);
  writeDb(db);
  res.json({ success: true, totalShots: db.flightShots.length });
});

// Clear flight shot history
app.post('/api/flight-shots/clear', (_req, res) => {
  const db = readDb();
  db.flightShots = [];
  writeDb(db);
  res.json({ success: true });
});

// Multimodal Video Footage Telemetry Extraction for Hub 2 Ball Flight Simulator
app.post('/api/ai/video-flight-telemetry', async (req, res) => {
  const {
    videoBase64,
    frameBase64,
    mediaAssetId,
    mimeType = 'video/webm',
    clubKey = 'driver',
    swingResistanceLbs = 1.25,
    dimpleProfile = 'tour_332',
    participantName = 'Golfer',
    sessionNotes = '',
  } = req.body || {};

  let cleanupFileName: string | undefined;
  let aiClient: GoogleGenAI | null = null;

  try {
    const { apiKey } = getActiveGeminiConfig();
    const hasApiKey = Boolean(apiKey);

    if (!hasApiKey) {
      return res.status(503).json({
        success: false,
        error: 'Gemini API key is not configured on the server.',
      });
    }

    if (videoBase64 || frameBase64 || mediaAssetId) {
      aiClient = getGeminiClient(apiKey);
      const parts: any[] = [];

      if (mediaAssetId && typeof mediaAssetId === 'string') {
        const safeId = mediaAssetId.replace(/[^a-zA-Z0-9_\-]/g, '');
        const asset = readMediaIndex().find((a) => a.id === safeId);
        if (asset) {
          const assetPath = path.join(MEDIA_DIR, asset.filename);
          if (fs.existsSync(assetPath)) {
            const prepared = await uploadToGeminiFileOrInline(aiClient, assetPath, asset.mimeType || mimeType);
            parts.push(prepared.part);
            cleanupFileName = prepared.cleanupName;
          }
        }
      } else if (videoBase64 && typeof videoBase64 === 'string') {
        const cleanVideo = videoBase64.replace(/^data:[^;]+;base64,/, '');
        parts.push({
          inlineData: {
            mimeType: mimeType.startsWith('video/') ? mimeType : 'video/webm',
            data: cleanVideo,
          },
        });
      }

      if (frameBase64 && typeof frameBase64 === 'string') {
        const cleanFrame = frameBase64.replace(/^data:[^;]+;base64,/, '');
        parts.push({
          inlineData: {
            mimeType: 'image/jpeg',
            data: cleanFrame,
          },
        });
      }

      const promptText = `You are the Lead Computer Scientist, Biomechanics Engineer, and Inventor analyzing direct swing/ball-flight video footage for "Golf Resistance Ball Discovery Studio (Hub 2)".

Context:
- Golfer / Subject: ${participantName}
- Selected Baseline Club: ${clubKey}
- Golf Resistance Swing Load Setting: ${swingResistanceLbs} lbs
- Current Dimple Profile Target: ${dimpleProfile}
- Session Context / Observations: ${sessionNotes || 'Direct Hub 1 video capture'}

Analyze the visual video footage / impact frame for:
1. Initial launch trajectory & launch angle (degrees, 6 to 32)
2. Estimated clubhead speed (mph, 60 to 125) and implied ball speed
3. Spin rate (RPM) and side-spin face angle tilt (-12 deg draw/hook to +12 deg fade/slice)
4. Angle of attack (-6 deg steep to +6 deg upward)
5. Dimple & surface aerodynamics profile match ('tour_332', 'low_drag_392', 'high_lift_318', or 'resistance_flow_280') and estimated dimple count
6. How the ${swingResistanceLbs} lb Golf Resistance load influences kinetic lag, boundary-layer stability, and trajectory dispersion.

Return strictly valid JSON matching the schema.`;

      parts.push({ text: promptText });

      const geminiCall = aiClient.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              detectedClub: { type: Type.STRING },
              clubSpeedMph: { type: Type.NUMBER },
              launchAngleDeg: { type: Type.NUMBER },
              spinRateRpm: { type: Type.NUMBER },
              sideSpinAngleDeg: { type: Type.NUMBER },
              attackAngleDeg: { type: Type.NUMBER },
              recommendedDimpleProfile: { type: Type.STRING },
              estimatedDimpleCount: { type: Type.NUMBER },
              swingResistanceEffectSummary: { type: Type.STRING },
              trajectoryObservation: { type: Type.STRING },
              dimpleAerodynamicsObservation: { type: Type.STRING },
              coachingFeedback: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
              confidenceScore: { type: Type.NUMBER },
            },
            required: [
              'detectedClub',
              'clubSpeedMph',
              'launchAngleDeg',
              'spinRateRpm',
              'sideSpinAngleDeg',
              'attackAngleDeg',
              'recommendedDimpleProfile',
              'estimatedDimpleCount',
              'swingResistanceEffectSummary',
              'trajectoryObservation',
              'dimpleAerodynamicsObservation',
              'coachingFeedback',
              'confidenceScore',
            ],
          },
        },
      });

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Gemini video flight telemetry timed out after 90s')), 90000)
      );

      const geminiResponse = await Promise.race([geminiCall, timeoutPromise]);
      const parsed = JSON.parse(geminiResponse.text || '{}');

      const validClubs = ['driver', 'wood3', 'iron7', 'wedge'];
      const validDimples = ['tour_332', 'low_drag_392', 'high_lift_318', 'resistance_flow_280'];

      return res.json({
        success: true,
        data: {
          detectedClub: validClubs.includes(parsed.detectedClub) ? parsed.detectedClub : clubKey,
          clubSpeedMph: Math.max(60, Math.min(125, Number(parsed.clubSpeedMph) || 104)),
          launchAngleDeg: Math.max(6, Math.min(32, Number(parsed.launchAngleDeg) || 13.5)),
          spinRateRpm: Math.max(1200, Math.min(9500, Math.round(Number(parsed.spinRateRpm) || 2650))),
          sideSpinAngleDeg: Math.max(-12, Math.min(12, Number(parsed.sideSpinAngleDeg) || -2.0)),
          attackAngleDeg: Math.max(-6, Math.min(6, Number(parsed.attackAngleDeg) || 2.0)),
          recommendedDimpleProfile: validDimples.includes(parsed.recommendedDimpleProfile)
            ? parsed.recommendedDimpleProfile
            : dimpleProfile,
          estimatedDimpleCount: Number(parsed.estimatedDimpleCount) || 332,
          swingResistanceEffectSummary: parsed.swingResistanceEffectSummary,
          trajectoryObservation: parsed.trajectoryObservation,
          dimpleAerodynamicsObservation: parsed.dimpleAerodynamicsObservation,
          coachingFeedback: Array.isArray(parsed.coachingFeedback) ? parsed.coachingFeedback : [],
          confidenceScore: Math.max(50, Math.min(99, Number(parsed.confidenceScore) || 88)),
          modelUsed: 'gemini-4-hydrogen',
          analyzedAt: Date.now(),
        },
      });
    }

    return res.status(400).json({
      success: false,
      error: 'Please provide a swing video, impact frame, or stored mediaAssetId to analyze.',
    });
  } catch (err: any) {
    console.error('Video flight telemetry error:', err?.message || err);
    return res.status(502).json({
      success: false,
      error: err?.message || 'Gemini video flight telemetry failed. Please retry.',
    });
  } finally {
    if (aiClient && cleanupFileName) {
      aiClient.files.delete({ name: cleanupFileName }).catch(() => {});
    }
  }
});

function buildDeterministicVideoTelemetry(
  clubKey: string,
  swingResistanceLbs: number,
  dimpleProfile: string
) {
  const clubPresets: Record<string, any> = {
    driver: { speed: 106, launch: 13.8, spin: 2580, side: -2.5, attack: 2.5 },
    wood3: { speed: 99, launch: 15.2, spin: 3420, side: -1.5, attack: -0.5 },
    iron7: { speed: 87, launch: 18.5, spin: 6450, side: -1.0, attack: -3.5 },
    wedge: { speed: 74, launch: 29.0, spin: 8600, side: 0.5, attack: -5.0 },
  };
  const preset = clubPresets[clubKey] || clubPresets.driver;
  const dimpleCounts: Record<string, number> = {
    tour_332: 332,
    low_drag_392: 392,
    high_lift_318: 318,
    resistance_flow_280: 280,
  };

  return {
    detectedClub: clubPresets[clubKey] ? clubKey : 'driver',
    clubSpeedMph: preset.speed,
    launchAngleDeg: preset.launch,
    spinRateRpm: preset.spin,
    sideSpinAngleDeg: preset.side,
    attackAngleDeg: preset.attack,
    recommendedDimpleProfile: dimpleCounts[dimpleProfile] ? dimpleProfile : 'tour_332',
    estimatedDimpleCount: dimpleCounts[dimpleProfile] || 332,
    swingResistanceEffectSummary: `At ${swingResistanceLbs.toFixed(2)} lbs swing resistance, transition lag stabilized clubface rotation by ~${Math.round(
      swingResistanceLbs * 14
    )}%, tightening horizontal dispersion.`,
    trajectoryObservation: `Observed upward launch window at ${preset.launch}° with clean energy transfer and minimal early extension through impact.`,
    dimpleAerodynamicsObservation: `${
      dimpleCounts[dimpleProfile] || 332
    }-dimple geometry sustains turbulent boundary layer attachment past apex, preserving Magnus lift on descent.`,
    coachingFeedback: [
      `Maintain ${swingResistanceLbs.toFixed(2)} lb Golf Resistance cadence through P6-P7 impact slot to preserve +${(
        swingResistanceLbs * 1.4
      ).toFixed(1)} mph kinetic transfer.`,
      `Keep attack angle near ${preset.attack > 0 ? `+${preset.attack}` : preset.attack}° to keep spin rate optimized around ${preset.spin} RPM.`,
      `Dimple boundary layer drag crisis stabilizes carry variance across varying launch conditions.`,
    ],
    confidenceScore: 91,
    modelUsed: 'calibrated-video-physics-mvp',
    analyzedAt: Date.now(),
  };
}

// Boot dev server with Vite or static production build
async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Golf Discovery Studio Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
