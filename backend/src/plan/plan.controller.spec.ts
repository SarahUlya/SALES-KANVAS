import { ForbiddenException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { PlanController } from './plan.controller';
import { PlanService } from './plan.service';
import { PERMISSIONS_KEY } from '../common/decorators/require-permission.decorator';
import { PLAN_STATUS } from './plan.dto';

describe('PlanController', () => {
  let controller: PlanController;
  let planService: {
    updateStatus: jest.Mock;
  };

  const makeUser = (
    roleName: string,
    permissions: string[] = [],
  ) =>
    ({
      id_user: 1,
      role: { name: roleName },
      permissions,
    }) as any;

  beforeEach(async () => {
    planService = {
      updateStatus: jest.fn().mockReturnValue({ success: true }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [PlanController],
      providers: [
        {
          provide: PlanService,
          useValue: planService,
        },
      ],
    }).compile();

    controller = module.get<PlanController>(PlanController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  it('requires plan:write permission for creation', () => {
    expect(
      Reflect.getMetadata(PERMISSIONS_KEY, PlanController.prototype.create),
    ).toEqual(['plan:write']);
  });

  it('requires plan:read permission for list and detail', () => {
    expect(
      Reflect.getMetadata(PERMISSIONS_KEY, PlanController.prototype.findAll),
    ).toEqual(['plan:read']);

    expect(
      Reflect.getMetadata(PERMISSIONS_KEY, PlanController.prototype.findOne),
    ).toEqual(['plan:read']);
  });

  it('requires plan:approve or plan:cancel permission for status updates', () => {
    expect(
      Reflect.getMetadata(
        PERMISSIONS_KEY,
        PlanController.prototype.updateStatus,
      ),
    ).toEqual(['plan:approve', 'plan:cancel']);
  });

  it('requires plan:write permission for revision', () => {
    expect(
      Reflect.getMetadata(PERMISSIONS_KEY, PlanController.prototype.revise),
    ).toEqual(['plan:write']);
  });

  it('allows a user with plan:approve permission to approve a Plan', () => {
    const dto = { status: PLAN_STATUS.DISETUJUI } as any;

    controller.updateStatus(1, dto, makeUser('Supervisor', ['plan:approve']));

    expect(planService.updateStatus).toHaveBeenCalledWith(1, dto);
  });

  it('rejects approval when the user lacks plan:approve permission', () => {
    const dto = { status: PLAN_STATUS.DISETUJUI } as any;

    expect(() =>
      controller.updateStatus(1, dto, makeUser('Sales', ['plan:write'])),
    ).toThrow(ForbiddenException);

    expect(planService.updateStatus).not.toHaveBeenCalled();
  });

  it('allows a user with plan:cancel permission to cancel a Plan', () => {
    const dto = { status: PLAN_STATUS.BATAL } as any;

    controller.updateStatus(1, dto, makeUser('Supervisor', ['plan:cancel']));

    expect(planService.updateStatus).toHaveBeenCalledWith(1, dto);
  });

  it('rejects cancellation when the user lacks plan:cancel permission', () => {
    const dto = { status: PLAN_STATUS.BATAL } as any;

    expect(() =>
      controller.updateStatus(1, dto, makeUser('Sales', ['plan:write'])),
    ).toThrow(ForbiddenException);

    expect(planService.updateStatus).not.toHaveBeenCalled();
  });

  it('allows Super Admin to update status without explicit permissions', () => {
    const dto = { status: PLAN_STATUS.DISETUJUI } as any;

    controller.updateStatus(1, dto, makeUser('Super Admin'));

    expect(planService.updateStatus).toHaveBeenCalledWith(1, dto);
  });
});