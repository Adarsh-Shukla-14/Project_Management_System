import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { Router } from 'express'
import multer from 'multer'
import { z } from 'zod'
import { env } from '../../config/env.js'
import { prisma } from '../../shared/prisma.js'
import { getParam } from '../../shared/pagination.js'
import { badRequest, forbidden, notFound } from '../../shared/http-error.js'
import {
  authenticate,
  canAccessProject,
  getAccessibleProjectIds,
  isAdmin,
  requirePermission,
} from '../../middleware/auth.js'
import { recordAudit } from '../../shared/audit.js'
import { EvidenceType } from '../../generated/prisma/index.js'

const ALLOWED_EXTENSIONS = new Set([
  '.png',
  '.jpg',
  '.jpeg',
  '.webp',
  '.pdf',
  '.txt',
  '.md',
  '.csv',
  '.json',
  '.log',
])

const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
])

const storageDir = path.resolve(env.EVIDENCE_STORAGE_DIR)
fs.mkdirSync(storageDir, { recursive: true })

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_EVIDENCE_SIZE_MB * 1024 * 1024,
    files: 1,
  },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase()
    if (!ALLOWED_EXTENSIONS.has(ext) || !ALLOWED_MIME_TYPES.has(file.mimetype)) {
      cb(
        badRequest(
          `Unsupported file type. Allowed: ${Array.from(ALLOWED_EXTENSIONS).join(', ')}`,
        ),
      )
      return
    }
    cb(null, true)
  },
})

const createEvidenceSchema = z.object({
  projectId: z.string().uuid(),
  taskId: z.string().uuid().nullable().optional(),
  type: z.nativeEnum(EvidenceType).default(EvidenceType.DOCUMENT),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(2000).optional(),
  externalUrl: z.string().trim().url().max(1000).optional(),
})

function sanitizeFileName(name: string): string {
  const base = path.basename(name)
  return base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120)
}

export const evidenceRouter = Router()
evidenceRouter.use(authenticate)

evidenceRouter.get('/', requirePermission('evidence.read'), async (request, response, next) => {
  try {
    const projectId =
      typeof request.query.projectId === 'string' && request.query.projectId.length > 0
        ? request.query.projectId
        : undefined
    const taskId =
      typeof request.query.taskId === 'string' && request.query.taskId.length > 0
        ? request.query.taskId
        : undefined

    const accessibleIds = await getAccessibleProjectIds(request.auth!)
    if (projectId && accessibleIds !== null && !accessibleIds.includes(projectId)) {
      throw forbidden('You do not have access to this project.')
    }

    const items = await prisma.evidence.findMany({
      where: {
        ...(projectId
          ? { projectId }
          : accessibleIds !== null
            ? { projectId: { in: accessibleIds } }
            : {}),
        ...(taskId ? { taskId } : {}),
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        projectId: true,
        taskId: true,
        type: true,
        title: true,
        description: true,
        originalName: true,
        mimeType: true,
        sizeBytes: true,
        checksumSha256: true,
        externalUrl: true,
        createdAt: true,
        project: { select: { id: true, code: true, name: true } },
        task: { select: { id: true, taskKey: true, title: true } },
        uploadedBy: { select: { id: true, fullName: true, email: true } },
      },
    })

    response.status(200).json({
      status: 'ok',
      data: items.map((item) => ({
        ...item,
        hasFile: Boolean(item.originalName),
      })),
    })
  } catch (error) {
    next(error)
  }
})

evidenceRouter.post(
  '/',
  requirePermission('evidence.write'),
  upload.single('file'),
  async (request, response, next) => {
    try {
      const rawBody = request.body as Record<string, unknown>
      const parsed = createEvidenceSchema.parse({
        projectId: rawBody.projectId,
        taskId: rawBody.taskId || undefined,
        type: rawBody.type || EvidenceType.DOCUMENT,
        title: rawBody.title,
        description: rawBody.description || undefined,
        externalUrl: rawBody.externalUrl || undefined,
      })

      const allowed = await canAccessProject(request.auth!, parsed.projectId)
      if (!allowed) throw forbidden('You do not have access to this project.')

      if (!request.file && !parsed.externalUrl) {
        throw badRequest('Attach a file or provide an external reference URL.')
      }

      let storageKey: string | null = null
      let originalName: string | null = null
      let mimeType: string | null = null
      let sizeBytes: number | null = null
      let checksumSha256: string | null = null

      if (request.file) {
        const ext = path.extname(request.file.originalname).toLowerCase()
        storageKey = `${crypto.randomUUID()}${ext}`
        const destination = path.resolve(storageDir, storageKey)
        if (!destination.startsWith(storageDir + path.sep)) {
          throw badRequest('Invalid file storage path.')
        }
        fs.writeFileSync(destination, request.file.buffer)
        originalName = sanitizeFileName(request.file.originalname)
        mimeType = request.file.mimetype
        sizeBytes = request.file.size
        checksumSha256 = crypto
          .createHash('sha256')
          .update(request.file.buffer)
          .digest('hex')
      }

      const record = await prisma.evidence.create({
        data: {
          projectId: parsed.projectId,
          taskId: parsed.taskId ?? null,
          uploadedById: request.auth!.userId,
          type: parsed.type,
          title: parsed.title,
          description: parsed.description ?? null,
          storageKey,
          originalName,
          mimeType,
          sizeBytes,
          checksumSha256,
          externalUrl: parsed.externalUrl ?? null,
        },
        include: {
          project: { select: { id: true, code: true, name: true } },
          task: { select: { id: true, taskKey: true, title: true } },
          uploadedBy: { select: { id: true, fullName: true, email: true } },
        },
      })

      await recordAudit({
        actorId: request.auth!.userId,
        action: 'EVIDENCE_CREATED',
        entityType: 'Evidence',
        entityId: record.id,
        details: { type: record.type, hasFile: Boolean(storageKey) },
        request,
      })

      response.status(201).json({
        status: 'ok',
        data: {
          ...record,
          storageKey: undefined,
          hasFile: Boolean(storageKey),
        },
      })
    } catch (error) {
      next(error)
    }
  },
)

evidenceRouter.get('/:id/download', requirePermission('evidence.read'), async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const record = await prisma.evidence.findUnique({ where: { id } })
    if (!record) throw notFound('Evidence record not found.')

    const allowed = await canAccessProject(request.auth!, record.projectId)
    if (!allowed) throw forbidden('You do not have access to this evidence.')

    if (!record.storageKey) {
      throw badRequest('This evidence record has no attached file.')
    }

    const filePath = path.resolve(storageDir, record.storageKey)
    if (!filePath.startsWith(storageDir + path.sep) || !fs.existsSync(filePath)) {
      throw notFound('Stored evidence file is missing.')
    }

    response.setHeader('Content-Type', record.mimeType ?? 'application/octet-stream')
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="${sanitizeFileName(record.originalName ?? 'evidence')}"`,
    )
    response.setHeader('X-Content-Type-Options', 'nosniff')
    fs.createReadStream(filePath).pipe(response)
  } catch (error) {
    next(error)
  }
})

evidenceRouter.delete('/:id', requirePermission('evidence.write'), async (request, response, next) => {
  try {
    const id = getParam(request.params.id)
    const record = await prisma.evidence.findUnique({ where: { id } })
    if (!record) throw notFound('Evidence record not found.')

    if (record.uploadedById !== request.auth!.userId && !isAdmin(request.auth!)) {
      throw forbidden('You can only delete evidence you uploaded.')
    }

    await prisma.evidence.delete({ where: { id } })
    if (record.storageKey) {
      const filePath = path.resolve(storageDir, record.storageKey)
      if (filePath.startsWith(storageDir + path.sep) && fs.existsSync(filePath)) {
        fs.unlinkSync(filePath)
      }
    }

    await recordAudit({
      actorId: request.auth!.userId,
      action: 'EVIDENCE_DELETED',
      entityType: 'Evidence',
      entityId: id,
      request,
    })

    response.status(200).json({ status: 'ok', message: 'Evidence deleted.' })
  } catch (error) {
    next(error)
  }
})
