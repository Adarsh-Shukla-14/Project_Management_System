import { Router } from 'express'
import { z } from 'zod'
import { prisma } from '../../shared/prisma.js'
import { authenticate, requirePermission } from '../../middleware/auth.js'
import {
  LearningResourceType,
  ProficiencyLevel,
  SkillCategory,
} from '../../generated/prisma/index.js'

const createSkillSchema = z.object({
  name: z.string().trim().min(2).max(100),
  category: z.nativeEnum(SkillCategory).default(SkillCategory.OTHER),
  description: z.string().trim().max(500).optional(),
})

const createResourceSchema = z.object({
  title: z.string().trim().min(2).max(180),
  type: z.nativeEnum(LearningResourceType).default(LearningResourceType.DOCUMENTATION),
  category: z.nativeEnum(SkillCategory).default(SkillCategory.BACKEND),
  url: z.string().trim().url().max(500).optional(),
  description: z.string().trim().max(1000).optional(),
})

const upsertSkillProgressSchema = z.object({
  skillId: z.string().uuid(),
  targetLevel: z.nativeEnum(ProficiencyLevel),
  currentLevel: z.nativeEnum(ProficiencyLevel),
  progressPercent: z.coerce.number().int().min(0).max(100),
  objective: z.string().trim().max(500).optional(),
  hoursLogged: z.coerce.number().min(0).max(2000).default(0),
})

export const knowledgeRouter = Router()
knowledgeRouter.use(authenticate)

knowledgeRouter.get('/skills', requirePermission('knowledge.read'), async (_req, res, next) => {
  try {
    const skills = await prisma.skill.findMany({
      include: {
        memberSkills: {
          include: { user: { select: { id: true, fullName: true, jobTitle: true } } },
        },
      },
      orderBy: [{ category: 'asc' }, { name: 'asc' }],
    })
    res.status(200).json({ status: 'ok', data: skills })
  } catch (error) {
    next(error)
  }
})

knowledgeRouter.post('/skills', requirePermission('knowledge.manage'), async (req, res, next) => {
  try {
    const parsed = createSkillSchema.parse(req.body)
    const skill = await prisma.skill.create({
      data: {
        name: parsed.name,
        category: parsed.category,
        description: parsed.description ?? null,
      },
    })
    res.status(201).json({ status: 'ok', data: skill })
  } catch (error) {
    next(error)
  }
})

knowledgeRouter.get('/resources', requirePermission('knowledge.read'), async (_req, res, next) => {
  try {
    const resources = await prisma.learningResource.findMany({
      where: { isPersonal: false },
      include: { addedBy: { select: { id: true, fullName: true } } },
      orderBy: { createdAt: 'desc' },
    })
    res.status(200).json({ status: 'ok', data: resources })
  } catch (error) {
    next(error)
  }
})

knowledgeRouter.post('/resources', requirePermission('knowledge.read'), async (req, res, next) => {
  try {
    const parsed = createResourceSchema.parse(req.body)
    const resource = await prisma.learningResource.create({
      data: {
        addedById: req.auth!.userId,
        title: parsed.title,
        type: parsed.type,
        category: parsed.category,
        url: parsed.url ?? null,
        description: parsed.description ?? null,
        isPersonal: false,
      },
      include: { addedBy: { select: { id: true, fullName: true } } },
    })
    res.status(201).json({ status: 'ok', data: resource })
  } catch (error) {
    next(error)
  }
})

knowledgeRouter.get('/objectives', requirePermission('knowledge.read'), async (req, res, next) => {
  try {
    const progress = await prisma.skillProgress.findMany({
      where: { userId: req.auth!.userId, isPersonal: false },
      include: { skill: true },
      orderBy: { updatedAt: 'desc' },
    })
    res.status(200).json({ status: 'ok', data: progress })
  } catch (error) {
    next(error)
  }
})

knowledgeRouter.post('/objectives', requirePermission('knowledge.read'), async (req, res, next) => {
  try {
    const parsed = upsertSkillProgressSchema.parse(req.body)
    const item = await prisma.skillProgress.upsert({
      where: { userId_skillId: { userId: req.auth!.userId, skillId: parsed.skillId } },
      update: {
        targetLevel: parsed.targetLevel,
        currentLevel: parsed.currentLevel,
        progressPercent: parsed.progressPercent,
        objective: parsed.objective ?? null,
        hoursLogged: parsed.hoursLogged,
        isPersonal: false,
      },
      create: {
        userId: req.auth!.userId,
        skillId: parsed.skillId,
        targetLevel: parsed.targetLevel,
        currentLevel: parsed.currentLevel,
        progressPercent: parsed.progressPercent,
        objective: parsed.objective ?? null,
        hoursLogged: parsed.hoursLogged,
        isPersonal: false,
      },
      include: { skill: true },
    })
    res.status(200).json({ status: 'ok', data: item })
  } catch (error) {
    next(error)
  }
})
