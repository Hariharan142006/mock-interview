import { Router } from 'express';
import { PortalType, UserRole } from '@mock/types';
import { authenticate } from '../../middleware/auth.middleware';
import { authorizePortal, authorizeRoles } from '../../middleware/rbac.middleware';
import { csvUpload } from '../../middleware/upload.middleware';
import { validateBody } from '../../middleware/validate.middleware';
import { questionsController } from './questions.controller';
import {
  bulkImportJsonSchema,
  createQuestionSchema,
  updateQuestionSchema,
} from './questions.validation';

export const questionsRouter = Router();

questionsRouter.use(
  authenticate,
  authorizePortal(PortalType.ADMIN),
  authorizeRoles(UserRole.SUPER_ADMIN)
);

questionsRouter.get('/', questionsController.list);
questionsRouter.get('/group/:groupId/versions', questionsController.getVersions);
questionsRouter.get('/:id', questionsController.getById);
questionsRouter.post('/', validateBody(createQuestionSchema), questionsController.create);
questionsRouter.put('/:id', validateBody(updateQuestionSchema), questionsController.update);
questionsRouter.patch('/:id', validateBody(updateQuestionSchema), questionsController.updateInPlace);
questionsRouter.delete('/:id', questionsController.remove);
questionsRouter.patch('/:id/active', questionsController.toggleActive);
questionsRouter.post(
  '/import/json',
  validateBody(bulkImportJsonSchema),
  questionsController.bulkImportJson
);
questionsRouter.post('/import/csv', csvUpload.single('file'), questionsController.bulkImportCsv);
