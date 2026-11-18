import { Router } from 'express';
import { query } from './db.js';
import { requireUser } from './auth.js';
import { createUploadUrl } from './storage.js';

export function createApiRouter() {
  const router = Router();

  async function findUser(subject) {
    const result = await query(
      'SELECT id FROM users WHERE auth_subject = $1',
      [subject]
    );
    return result.rows[0];
  }

  router.get('/health', (_request, response) => {
    response.json({ ok: true, service: 'fall-cloud-api' });
  });

  router.use(requireUser);

  router.get('/me', async (request, response, next) => {
    try {
      const result = await query(`
        INSERT INTO users (auth_subject, email, display_name)
        VALUES ($1, $2, $3)
        ON CONFLICT (auth_subject) DO UPDATE SET
          email = EXCLUDED.email,
          display_name = EXCLUDED.display_name,
          updated_at = now()
        RETURNING id, auth_subject, email, display_name, avatar_url
      `, [request.user.subject, request.user.email, request.user.name]);
      response.json(result.rows[0]);
    } catch (error) {
      next(error);
    }
  });

  router.get('/projects', async (request, response, next) => {
    try {
      const result = await query(`
        SELECT p.id, p.organization_id, p.name, p.description, pm.role,
               p.created_at, p.updated_at
        FROM projects p
        JOIN project_members pm ON pm.project_id = p.id
        JOIN users u ON u.id = pm.user_id
        WHERE u.auth_subject = $1 AND p.archived_at IS NULL
        ORDER BY p.updated_at DESC
      `, [request.user.subject]);
      response.json({ projects: result.rows });
    } catch (error) {
      next(error);
    }
  });

  router.post('/organizations', async (request, response, next) => {
    const { name } = request.body || {};
    if (!name?.trim()) return response.status(400).json({ error: 'name is required' });
    try {
      const user = await findUser(request.user.subject);
      if (!user) return response.status(400).json({ error: 'Call /api/me before creating an organization' });

      const result = await query(`
        WITH created AS (
          INSERT INTO organizations (name, created_by)
          VALUES ($1, $2)
          RETURNING id, name, created_at
        )
        SELECT * FROM created
      `, [name.trim(), user.id]);
      await query(`
        INSERT INTO organization_members (organization_id, user_id, role)
        VALUES ($1, $2, 'owner')
      `, [result.rows[0].id, user.id]);
      response.status(201).json(result.rows[0]);
    } catch (error) {
      next(error);
    }
  });

  router.post('/projects', async (request, response, next) => {
    const { name, description = '', organizationId } = request.body || {};
    if (!name || !organizationId) {
      return response.status(400).json({ error: 'name and organizationId are required' });
    }
    try {
      const user = await findUser(request.user.subject);
      if (!user) return response.status(400).json({ error: 'Call /api/me before creating a project' });
      const membership = await query(`
        SELECT 1 FROM organization_members
        WHERE organization_id = $1 AND user_id = $2 AND role IN ('owner', 'admin')
      `, [organizationId, user.id]);
      if (!membership.rowCount) return response.status(403).json({ error: 'Organization access denied' });

      const result = await query(`
        WITH actor AS (
          SELECT id FROM users WHERE id = $1
        ), created AS (
          INSERT INTO projects (organization_id, name, description, created_by)
          SELECT $2, $3, $4, id FROM actor
          RETURNING *
        )
        SELECT created.*, 'manager' AS role FROM created
      `, [user.id, organizationId, name.trim(), description.trim()]);
      if (!result.rows[0]) return response.status(403).json({ error: 'User is not available' });
      response.status(201).json(result.rows[0]);
    } catch (error) {
      next(error);
    }
  });

  router.get('/projects/:projectId/tasks', async (request, response, next) => {
    try {
      const result = await query(`
        SELECT t.* FROM tasks t
        JOIN project_members pm ON pm.project_id = t.project_id
        JOIN users u ON u.id = pm.user_id
        WHERE t.project_id = $1 AND u.auth_subject = $2
        ORDER BY t.updated_at DESC
      `, [request.params.projectId, request.user.subject]);
      response.json({ tasks: result.rows });
    } catch (error) {
      next(error);
    }
  });

  router.post('/projects/:projectId/files/upload-url', async (request, response, next) => {
    const { originalName, contentType, sizeBytes } = request.body || {};
    if (!originalName || !contentType || !Number.isInteger(sizeBytes) || sizeBytes < 0) {
      return response.status(400).json({ error: 'originalName, contentType, and sizeBytes are required' });
    }
    try {
      const access = await query(`
        SELECT 1 FROM project_members pm
        JOIN users u ON u.id = pm.user_id
        WHERE pm.project_id = $1 AND u.auth_subject = $2
      `, [request.params.projectId, request.user.subject]);
      if (!access.rowCount) return response.status(403).json({ error: 'Project access denied' });

      const upload = await createUploadUrl({
        projectId: request.params.projectId,
        originalName,
        contentType
      });
      response.json(upload);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
