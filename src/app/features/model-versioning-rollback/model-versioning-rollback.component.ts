import { Component } from '@angular/core';
import {
  ConfirmationService,
  MessageService
} from 'primeng/api';

export interface ModelVersion {
  modelId: string;
  modelName: string;
  version: string;
  environment: string;
  status: 'Active' | 'Inactive' | 'Failed' | 'Registered';
  updatedAt: string;
}

export interface ModelDeployment {
  modelId: string;
  modelName: string;
  version: string;
  environment: string;
  status: 'Active' | 'Inactive' | 'Failed';
  updatedAt: string;
}

export interface AuditLog {
  timestamp: string;
  action: string;
  modelName: string;
  version: string;
  performedBy: string;
  details: string;
}

@Component({
  selector: 'app-model-versioning-rollback',
  templateUrl: './model-versioning-rollback.component.html',
  styleUrls: ['./model-versioning-rollback.component.scss']
})
export class ModelVersioningRollbackComponent {
  activeTabIndex = 0;

  registrySearch = '';
  registryStatusFilter: string | null = null;
  deploymentSearch = '';
  auditSearch = '';

  registerDialogVisible = false;
  deployDialogVisible = false;

  selectedModel: ModelVersion | null = null;
  selectedEnvironment = 'Production';

  username = 'Operator';

  statusOptions = [
    { label: 'Active', value: 'Active' },
    { label: 'Inactive', value: 'Inactive' },
    { label: 'Failed', value: 'Failed' },
    { label: 'Registered', value: 'Registered' }
  ];

  environmentOptions = [
    { label: 'Development', value: 'Development' },
    { label: 'Staging', value: 'Staging' },
    { label: 'Production', value: 'Production' }
  ];

  registerFormData = this.createEmptyForm();

  models: ModelVersion[] = [
    {
      modelId: 'CV-001',
      modelName: 'Surface Defect Detection',
      version: 'v1.2.0',
      environment: 'Production',
      status: 'Active',
      updatedAt: '2026-10-12 09:30'
    },
    {
      modelId: 'CV-001',
      modelName: 'Surface Defect Detection',
      version: 'v1.1.0',
      environment: 'Staging',
      status: 'Inactive',
      updatedAt: '2026-10-10 15:20'
    },
    {
      modelId: 'CV-002',
      modelName: 'Object Classification',
      version: 'v2.0.0',
      environment: 'Production',
      status: 'Active',
      updatedAt: '2026-10-11 12:45'
    },
    {
      modelId: 'CV-003',
      modelName: 'PPE Compliance',
      version: 'v1.0.0',
      environment: 'Development',
      status: 'Registered',
      updatedAt: '2026-10-09 11:15'
    }
  ];

  deployments: ModelDeployment[] = [
    {
      modelId: 'CV-001',
      modelName: 'Surface Defect Detection',
      version: 'v1.2.0',
      environment: 'Production',
      status: 'Active',
      updatedAt: '2026-10-12 09:30'
    },
    {
      modelId: 'CV-002',
      modelName: 'Object Classification',
      version: 'v2.0.0',
      environment: 'Production',
      status: 'Active',
      updatedAt: '2026-10-11 12:45'
    },
    {
      modelId: 'CV-001',
      modelName: 'Surface Defect Detection',
      version: 'v1.1.0',
      environment: 'Staging',
      status: 'Inactive',
      updatedAt: '2026-10-10 15:20'
    }
  ];

  auditLogs: AuditLog[] = [
    {
      timestamp: '2026-10-12 09:30',
      action: 'Deploy',
      modelName: 'Surface Defect Detection',
      version: 'v1.2.0',
      performedBy: 'Operator',
      details: 'Version deployed to Production'
    },
    {
      timestamp: '2026-10-11 12:45',
      action: 'Deploy',
      modelName: 'Object Classification',
      version: 'v2.0.0',
      performedBy: 'Admin',
      details: 'Version deployed to Production'
    },
    {
      timestamp: '2026-10-10 15:20',
      action: 'Register',
      modelName: 'Surface Defect Detection',
      version: 'v1.1.0',
      performedBy: 'Operator',
      details: 'Model version registered'
    }
  ];

  constructor(
    private confirmationService: ConfirmationService,
    private messageService: MessageService
  ) {}

  get registeredModels(): number {
    return this.models.length;
  }

  get activeDeployments(): number {
    return this.deployments.filter(item => item.status === 'Active').length;
  }

  get rollbackEvents(): number {
    return this.auditLogs.filter(item => item.action === 'Rollback').length;
  }

  get recentVersions(): ModelVersion[] {
    return [...this.models].slice(0, 5);
  }

  get filteredModels(): ModelVersion[] {
    const query = this.registrySearch.trim().toLowerCase();

    return this.models.filter(model => {
      const matchesSearch =
        !query ||
        model.modelName.toLowerCase().includes(query) ||
        model.modelId.toLowerCase().includes(query) ||
        model.version.toLowerCase().includes(query);

      const matchesStatus =
        !this.registryStatusFilter ||
        model.status === this.registryStatusFilter;

      return matchesSearch && matchesStatus;
    });
  }

  get filteredDeployments(): ModelDeployment[] {
    const query = this.deploymentSearch.trim().toLowerCase();

    return this.deployments.filter(deployment =>
      deployment.modelName.toLowerCase().includes(query) ||
      deployment.modelId.toLowerCase().includes(query) ||
      deployment.environment.toLowerCase().includes(query) ||
      deployment.version.toLowerCase().includes(query)
    );
  }

  get filteredAuditLogs(): AuditLog[] {
    const query = this.auditSearch.trim().toLowerCase();

    return this.auditLogs.filter(log =>
      log.action.toLowerCase().includes(query) ||
      log.modelName.toLowerCase().includes(query) ||
      log.version.toLowerCase().includes(query) ||
      log.performedBy.toLowerCase().includes(query) ||
      log.details.toLowerCase().includes(query)
    );
  }

  openRegisterDialog(): void {
    this.registerFormData = this.createEmptyForm();
    this.registerDialogVisible = true;
  }

  registerVersion(): void {
    const form = this.registerFormData;

    if (
      !form.modelName.trim() ||
      !form.modelId.trim() ||
      !form.version.trim()
    ) {
      this.showMessage(
        'warn',
        'Validation',
        'Please complete all required fields.'
      );
      return;
    }

    const duplicate = this.models.some(model =>
      model.modelId.toLowerCase() === form.modelId.trim().toLowerCase() &&
      model.version.toLowerCase() === form.version.trim().toLowerCase()
    );

    if (duplicate) {
      this.showMessage(
        'warn',
        'Duplicate Version',
        'This model ID and version are already registered.'
      );
      return;
    }

    const model: ModelVersion = {
      modelId: form.modelId.trim(),
      modelName: form.modelName.trim(),
      version: form.version.trim(),
      environment: form.environment,
      status: 'Registered',
      updatedAt: this.now()
    };

    this.models = [model, ...this.models];

    this.addAuditLog(
      'Register',
      model,
      'Model version registered'
    );

    this.registerDialogVisible = false;
    this.activeTabIndex = 1;

    this.showMessage(
      'success',
      'Version Registered',
      `${model.modelName} ${model.version} was registered.`
    );
  }

  deployVersion(model: ModelVersion): void {
    this.selectedModel = model;
    this.selectedEnvironment = model.environment || 'Production';
    this.deployDialogVisible = true;
  }

  confirmDeployment(): void {
    if (!this.selectedModel) {
      return;
    }

    const model = this.selectedModel;
    const environment = this.selectedEnvironment;

    this.confirmationService.confirm({
      header: 'Confirm Deployment',
      message:
        `Deploy ${model.modelName} ${model.version} to ${environment}?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Deploy',
      rejectLabel: 'Cancel',
      accept: () => {
        this.deployments = this.deployments.map(deployment => {
          if (deployment.environment === environment &&
              deployment.modelId === model.modelId) {
            return { ...deployment, status: 'Inactive' };
          }

          return deployment;
        });

        const existingDeployment = this.deployments.find(deployment =>
          deployment.modelId === model.modelId &&
          deployment.version === model.version &&
          deployment.environment === environment
        );

        if (existingDeployment) {
          this.deployments = this.deployments.map(deployment =>
            deployment === existingDeployment
              ? { ...deployment, status: 'Active', updatedAt: this.now() }
              : deployment
          );
        } else {
          this.deployments = [
            {
              modelId: model.modelId,
              modelName: model.modelName,
              version: model.version,
              environment,
              status: 'Active',
              updatedAt: this.now()
            },
            ...this.deployments
          ];
        }

        this.models = this.models.map(item => {
          if (
            item.modelId === model.modelId &&
            item.version === model.version
          ) {
            return {
              ...item,
              environment,
              status: 'Active',
              updatedAt: this.now()
            };
          }

          if (
            item.modelId === model.modelId &&
            item.status === 'Active' &&
            item.environment === environment
          ) {
            return { ...item, status: 'Inactive' };
          }

          return item;
        });

        this.addAuditLog(
          'Deploy',
          model,
          `Version deployed to ${environment}`
        );

        this.deployDialogVisible = false;

        this.showMessage(
          'success',
          'Deployment Successful',
          `${model.version} is active in ${environment}.`
        );
      }
    });
  }

  rollbackVersion(model: ModelVersion): void {
    this.confirmationService.confirm({
      header: 'Confirm Rollback',
      message:
        `Roll back ${model.modelName} to ${model.version} in ${model.environment}?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Roll Back',
      rejectLabel: 'Cancel',
      accept: () => this.performRollback(model, model.environment)
    });
  }

  rollbackDeployment(deployment: ModelDeployment): void {
    const model = this.models.find(item =>
      item.modelId === deployment.modelId &&
      item.version === deployment.version
    );

    if (!model) {
      this.showMessage(
        'warn',
        'Version Not Found',
        'The selected deployment has no matching registered model version.'
      );
      return;
    }

    this.confirmationService.confirm({
      header: 'Confirm Rollback',
      message:
        `Roll back ${deployment.modelName} in ${deployment.environment} to ${deployment.version}?`,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: 'Roll Back',
      rejectLabel: 'Cancel',
      accept: () => this.performRollback(model, deployment.environment)
    });
  }

  private performRollback(
    model: ModelVersion,
    environment: string
  ): void {
    this.deployments = this.deployments.map(deployment => {
      if (
        deployment.modelId === model.modelId &&
        deployment.environment === environment
      ) {
        return {
          ...deployment,
          status:
            deployment.version === model.version ? 'Active' : 'Inactive',
          updatedAt: this.now()
        };
      }

      return deployment;
    });

    const matchingDeployment = this.deployments.some(deployment =>
      deployment.modelId === model.modelId &&
      deployment.version === model.version &&
      deployment.environment === environment
    );

    if (!matchingDeployment) {
      this.deployments = [
        {
          modelId: model.modelId,
          modelName: model.modelName,
          version: model.version,
          environment,
          status: 'Active',
          updatedAt: this.now()
        },
        ...this.deployments
      ];
    }

    this.models = this.models.map(item => {
      if (item.modelId !== model.modelId) {
        return item;
      }

      if (item.version === model.version) {
        return {
          ...item,
          environment,
          status: 'Active',
          updatedAt: this.now()
        };
      }

      if (item.environment === environment && item.status === 'Active') {
        return { ...item, status: 'Inactive' };
      }

      return item;
    });

    this.addAuditLog(
      'Rollback',
      model,
      `Rollback completed in ${environment}`
    );

    this.showMessage(
      'success',
      'Rollback Successful',
      `${model.modelName} ${model.version} is active in ${environment}.`
    );
  }

  countDeployments(
    status: 'Active' | 'Inactive' | 'Failed'
  ): number {
    return this.deployments.filter(item => item.status === status).length;
  }

  deploymentPercentage(
    status: 'Active' | 'Inactive' | 'Failed'
  ): number {
    if (!this.deployments.length) {
      return 0;
    }

    return Math.round(
      (this.countDeployments(status) / this.deployments.length) * 100
    );
  }

  getSeverity(
    status: string
  ): 'success' | 'info' | 'warning' | 'danger' | 'secondary' {
    switch (status.toLowerCase()) {
      case 'active':
      case 'deploy':
      case 'rollback':
        return 'success';

      case 'registered':
      case 'register':
        return 'info';

      case 'inactive':
        return 'warning';

      case 'failed':
        return 'danger';

      default:
        return 'secondary';
    }
  }

  private addAuditLog(
    action: string,
    model: ModelVersion,
    details: string
  ): void {
    this.auditLogs = [
      {
        timestamp: this.now(),
        action,
        modelName: model.modelName,
        version: model.version,
        performedBy: this.username,
        details
      },
      ...this.auditLogs
    ];
  }

  private showMessage(
    severity: 'success' | 'info' | 'warn' | 'error',
    summary: string,
    detail: string
  ): void {
    this.messageService.add({
      severity,
      summary,
      detail,
      life: 3500
    });
  }

  private now(): string {
    return new Date().toLocaleString();
  }

  private createEmptyForm(): {
    modelName: string;
    modelId: string;
    version: string;
    environment: string;
  } {
    return {
      modelName: '',
      modelId: '',
      version: '',
      environment: 'Development'
    };
  }
}
