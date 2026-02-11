import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Workflow,
  Zap,
  Plus,
  Search,
  Play,
  Settings,
  Clock,
  GitBranch,
  CheckCircle,
  XCircle,
  Edit,
  Trash2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useTenant } from "@/contexts/tenant-context";
import type { WorkflowTemplate, WorkflowInstance } from "@shared/schema";

const categories = [
  { value: "risk_assessment", label: "Risk Assessment" },
  { value: "policy_approval", label: "Policy Approval" },
  { value: "vendor_review", label: "Vendor Review" },
  { value: "incident_response", label: "Incident Response" },
  { value: "compliance_check", label: "Compliance Check" },
  { value: "audit_preparation", label: "Audit Preparation" },
  { value: "data_privacy", label: "Data Privacy" },
  { value: "custom", label: "Custom" },
];

const triggerTypes = [
  { value: "manual", label: "Manual" },
  { value: "scheduled", label: "Scheduled" },
  { value: "event_driven", label: "Event Driven" },
  { value: "conditional", label: "Conditional" },
];

const templateStatusColors: Record<string, string> = {
  active: "bg-chart-2 text-white border-0",
  inactive: "bg-muted text-muted-foreground border-0",
  draft: "bg-chart-1 text-white border-0",
};

const instanceStatusColors: Record<string, string> = {
  pending: "bg-chart-1 text-white border-0",
  running: "bg-primary text-primary-foreground border-0",
  completed: "bg-chart-2 text-white border-0",
  failed: "bg-destructive text-white border-0",
  cancelled: "bg-muted text-muted-foreground border-0",
};

function getTemplateStatus(template: WorkflowTemplate): string {
  if (template.isActive === false) return "inactive";
  if (template.version === 0) return "draft";
  return "active";
}

function getStepsCount(steps: unknown): number {
  if (Array.isArray(steps)) return steps.length;
  if (steps && typeof steps === "object") return Object.keys(steps).length;
  return 0;
}

const workflowFormSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  description: z.string().optional(),
  entityType: z.string().min(1, "Category is required"),
  triggerType: z.string().min(1, "Trigger type is required"),
  isActive: z.boolean(),
  steps: z.string().optional(),
  triggerConditions: z.string().optional(),
  actions: z.string().optional(),
  escalationRules: z.string().optional(),
  slaHours: z.number().min(0).optional(),
});

type WorkflowFormValues = z.infer<typeof workflowFormSchema>;

function parseJsonSafe(str: string | undefined): unknown {
  if (!str || str.trim() === "") return null;
  try {
    return JSON.parse(str);
  } catch {
    return null;
  }
}

function stringifyJsonSafe(val: unknown): string {
  if (val === null || val === undefined) return "";
  try {
    return JSON.stringify(val, null, 2);
  } catch {
    return "";
  }
}

export default function WorkflowBuilderPage() {
  const { toast } = useToast();
  const { currentTenantId } = useTenant();
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<WorkflowTemplate | null>(null);
  const [activeTab, setActiveTab] = useState("templates");

  const { data: templates = [], isLoading: templatesLoading } = useQuery<WorkflowTemplate[]>({
    queryKey: ["/api/workflow-templates", currentTenantId],
  });

  const { data: instances = [], isLoading: instancesLoading } = useQuery<WorkflowInstance[]>({
    queryKey: ["/api/workflow-instances", currentTenantId],
  });

  const form = useForm<WorkflowFormValues>({
    resolver: zodResolver(workflowFormSchema),
    defaultValues: {
      name: "",
      description: "",
      entityType: "",
      triggerType: "manual",
      isActive: true,
      steps: "",
      triggerConditions: "",
      actions: "",
      escalationRules: "",
      slaHours: 0,
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: WorkflowFormValues) => {
      const payload = {
        name: data.name,
        description: data.description || "",
        entityType: data.entityType,
        triggerType: data.triggerType,
        isActive: data.isActive,
        steps: parseJsonSafe(data.steps),
        triggerConditions: parseJsonSafe(data.triggerConditions),
        tenantId: currentTenantId,
      };
      return apiRequest("POST", "/api/workflow-templates", payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/workflow-templates"] });
      closeDialog();
      toast({ title: "Workflow template created successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to create template", description: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: WorkflowFormValues) => {
      if (!editingTemplate) return;
      const payload = {
        name: data.name,
        description: data.description || "",
        entityType: data.entityType,
        triggerType: data.triggerType,
        isActive: data.isActive,
        steps: parseJsonSafe(data.steps),
        triggerConditions: parseJsonSafe(data.triggerConditions),
      };
      return apiRequest("PATCH", `/api/workflow-templates/${editingTemplate.id}`, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/workflow-templates"] });
      closeDialog();
      toast({ title: "Workflow template updated successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to update template", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/workflow-templates/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/workflow-templates"] });
      toast({ title: "Workflow template deleted" });
    },
    onError: (error: Error) => {
      toast({ title: "Failed to delete template", description: error.message, variant: "destructive" });
    },
  });

  function openCreateDialog() {
    setEditingTemplate(null);
    form.reset({
      name: "",
      description: "",
      entityType: "",
      triggerType: "manual",
      isActive: true,
      steps: "",
      triggerConditions: "",
      actions: "",
      escalationRules: "",
      slaHours: 0,
    });
    setIsDialogOpen(true);
  }

  function openEditDialog(template: WorkflowTemplate) {
    setEditingTemplate(template);
    form.reset({
      name: template.name,
      description: template.description || "",
      entityType: template.entityType,
      triggerType: template.triggerType || "manual",
      isActive: template.isActive !== false,
      steps: stringifyJsonSafe(template.steps),
      triggerConditions: stringifyJsonSafe(template.triggerConditions),
      actions: "",
      escalationRules: "",
      slaHours: 0,
    });
    setIsDialogOpen(true);
  }

  function closeDialog() {
    setIsDialogOpen(false);
    setEditingTemplate(null);
    form.reset();
  }

  function onSubmit(data: WorkflowFormValues) {
    if (editingTemplate) {
      updateMutation.mutate(data);
    } else {
      createMutation.mutate(data);
    }
  }

  const filteredTemplates = useMemo(() => {
    return templates.filter((t) => {
      const matchesSearch =
        !searchQuery ||
        t.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        t.description?.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesCategory = categoryFilter === "all" || t.entityType === categoryFilter;
      return matchesSearch && matchesCategory;
    });
  }, [templates, searchQuery, categoryFilter]);

  const stats = useMemo(() => {
    const totalWorkflows = templates.length;
    const activeWorkflows = templates.filter((t) => t.isActive !== false).length;
    const totalSteps = templates.reduce((sum, t) => sum + getStepsCount(t.steps), 0);
    const avgSteps = totalWorkflows > 0 ? Math.round(totalSteps / totalWorkflows) : 0;
    const totalExecutions = instances.length;
    return { totalWorkflows, activeWorkflows, avgSteps, totalExecutions };
  }, [templates, instances]);

  const templateMap = useMemo(() => {
    const map: Record<string, string> = {};
    templates.forEach((t) => {
      map[t.id] = t.name;
    });
    return map;
  }, [templates]);

  if (templatesLoading || instancesLoading) {
    return (
      <div className="p-6">
        <div className="flex items-center justify-between mb-6">
          <Skeleton className="h-8 w-48" />
          <Skeleton className="h-10 w-36" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="p-6" data-testid="workflow-builder-page">
      <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-page-title">Workflow Builder</h1>
          <p className="text-muted-foreground">Design, automate, and manage GRC workflows</p>
        </div>
        <Button onClick={openCreateDialog} data-testid="button-create-workflow">
          <Plus className="h-4 w-4 mr-2" /> New Workflow
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <Card data-testid="card-total-workflows">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-primary/10">
                <Workflow className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="stat-total-workflows">{stats.totalWorkflows}</p>
                <p className="text-xs text-muted-foreground">Total Workflows</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card data-testid="card-active-workflows">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-chart-2/10">
                <CheckCircle className="h-5 w-5 text-chart-2" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="stat-active-workflows">{stats.activeWorkflows}</p>
                <p className="text-xs text-muted-foreground">Active Workflows</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card data-testid="card-avg-steps">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-chart-1/10">
                <GitBranch className="h-5 w-5 text-chart-1" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="stat-avg-steps">{stats.avgSteps}</p>
                <p className="text-xs text-muted-foreground">Avg Steps Per Workflow</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card data-testid="card-total-executions">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-chart-3/10">
                <Zap className="h-5 w-5 text-chart-3" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="stat-total-executions">{stats.totalExecutions}</p>
                <p className="text-xs text-muted-foreground">Total Executions</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} data-testid="tabs-workflow">
        <TabsList className="mb-4">
          <TabsTrigger value="templates" data-testid="tab-templates">
            <Settings className="h-4 w-4 mr-1.5" /> Templates
          </TabsTrigger>
          <TabsTrigger value="instances" data-testid="tab-instances">
            <Play className="h-4 w-4 mr-1.5" /> Instances
          </TabsTrigger>
        </TabsList>

        <TabsContent value="templates">
          <div className="flex items-center gap-4 mb-4 flex-wrap">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search workflows..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
                data-testid="input-search-workflows"
              />
            </div>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-48" data-testid="select-category-filter">
                <SelectValue placeholder="All Categories" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {categories.map((cat) => (
                  <SelectItem key={cat.value} value={cat.value}>
                    {cat.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <Card>
            <Table data-testid="table-workflow-templates">
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Steps</TableHead>
                  <TableHead>Trigger Type</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredTemplates.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-12">
                      <Workflow className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
                      <p className="text-muted-foreground mb-3">
                        {searchQuery || categoryFilter !== "all"
                          ? "No workflows match your filters"
                          : "No workflow templates yet"}
                      </p>
                      <Button onClick={openCreateDialog} variant="outline" data-testid="button-create-first-workflow">
                        <Plus className="h-4 w-4 mr-2" /> Create Workflow
                      </Button>
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredTemplates.map((template) => {
                    const status = getTemplateStatus(template);
                    const categoryLabel =
                      categories.find((c) => c.value === template.entityType)?.label ||
                      template.entityType;
                    const triggerLabel =
                      triggerTypes.find((t) => t.value === template.triggerType)?.label ||
                      template.triggerType;
                    return (
                      <TableRow key={template.id} data-testid={`row-template-${template.id}`}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Workflow className="h-4 w-4 text-muted-foreground" />
                            <span className="font-medium" data-testid={`text-template-name-${template.id}`}>
                              {template.name}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" data-testid={`badge-category-${template.id}`}>
                            {categoryLabel}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge
                            className={templateStatusColors[status] || ""}
                            data-testid={`badge-status-${template.id}`}
                          >
                            {status}
                          </Badge>
                        </TableCell>
                        <TableCell data-testid={`text-steps-${template.id}`}>
                          {getStepsCount(template.steps)}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                            <span data-testid={`text-trigger-${template.id}`}>{triggerLabel}</span>
                          </div>
                        </TableCell>
                        <TableCell data-testid={`text-created-${template.id}`}>
                          {template.createdAt
                            ? new Date(template.createdAt).toLocaleDateString()
                            : "-"}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => openEditDialog(template)}
                              data-testid={`button-edit-template-${template.id}`}
                            >
                              <Edit className="h-4 w-4" />
                            </Button>
                            <Button
                              size="icon"
                              variant="ghost"
                              onClick={() => deleteMutation.mutate(template.id)}
                              data-testid={`button-delete-template-${template.id}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="instances">
          <Card>
            <Table data-testid="table-workflow-instances">
              <TableHeader>
                <TableRow>
                  <TableHead>Template</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Current Step</TableHead>
                  <TableHead>Started At</TableHead>
                  <TableHead>Completed At</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {instances.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-12">
                      <Play className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
                      <p className="text-muted-foreground">No workflow instances yet</p>
                    </TableCell>
                  </TableRow>
                ) : (
                  instances.map((instance) => {
                    const statusStyle =
                      instanceStatusColors[instance.status || "pending"] || "";
                    return (
                      <TableRow key={instance.id} data-testid={`row-instance-${instance.id}`}>
                        <TableCell>
                          <span className="font-medium" data-testid={`text-instance-template-${instance.id}`}>
                            {(instance.templateId && templateMap[instance.templateId]) ||
                              instance.templateId ||
                              "-"}
                          </span>
                        </TableCell>
                        <TableCell>
                          <Badge
                            className={statusStyle}
                            data-testid={`badge-instance-status-${instance.id}`}
                          >
                            {instance.status || "pending"}
                          </Badge>
                        </TableCell>
                        <TableCell data-testid={`text-instance-step-${instance.id}`}>
                          {instance.currentStep ?? 0}
                        </TableCell>
                        <TableCell data-testid={`text-instance-started-${instance.id}`}>
                          {instance.startedAt
                            ? new Date(instance.startedAt).toLocaleString()
                            : "-"}
                        </TableCell>
                        <TableCell data-testid={`text-instance-completed-${instance.id}`}>
                          {instance.completedAt
                            ? new Date(instance.completedAt).toLocaleString()
                            : "-"}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle data-testid="text-dialog-title">
              {editingTemplate ? "Edit Workflow Template" : "Create Workflow Template"}
            </DialogTitle>
            <DialogDescription>
              {editingTemplate
                ? "Update the workflow template configuration"
                : "Define a new workflow template for your GRC processes"}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl>
                      <Input placeholder="Workflow name" {...field} data-testid="input-workflow-name" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Describe the workflow purpose..."
                        {...field}
                        data-testid="input-workflow-description"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="entityType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Category</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-workflow-category">
                            <SelectValue placeholder="Select category" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {categories.map((cat) => (
                            <SelectItem key={cat.value} value={cat.value}>
                              {cat.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="triggerType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Trigger Type</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-workflow-trigger">
                            <SelectValue placeholder="Select trigger" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {triggerTypes.map((t) => (
                            <SelectItem key={t.value} value={t.value}>
                              {t.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="isActive"
                render={({ field }) => (
                  <FormItem className="flex items-center gap-3">
                    <FormLabel className="mt-0">Active</FormLabel>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        data-testid="switch-workflow-active"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="slaHours"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>SLA Hours</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        placeholder="0"
                        value={field.value ?? ""}
                        onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : 0)}
                        data-testid="input-workflow-sla"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="steps"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Steps (JSON)</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder='[{"name": "Review", "type": "approval"}]'
                        className="font-mono text-sm min-h-[100px]"
                        {...field}
                        data-testid="textarea-workflow-steps"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="triggerConditions"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Conditions (JSON)</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder='{"when": "risk_score > 15"}'
                        className="font-mono text-sm min-h-[80px]"
                        {...field}
                        data-testid="textarea-workflow-conditions"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="actions"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Actions (JSON)</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder='[{"type": "notify", "target": "owner"}]'
                        className="font-mono text-sm min-h-[80px]"
                        {...field}
                        data-testid="textarea-workflow-actions"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="escalationRules"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Escalation Rules (JSON)</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder='{"afterHours": 24, "escalateTo": "manager"}'
                        className="font-mono text-sm min-h-[80px]"
                        {...field}
                        data-testid="textarea-workflow-escalation"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <DialogFooter>
                <Button type="button" variant="outline" onClick={closeDialog} data-testid="button-cancel-workflow">
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createMutation.isPending || updateMutation.isPending}
                  data-testid="button-submit-workflow"
                >
                  {createMutation.isPending || updateMutation.isPending
                    ? "Saving..."
                    : editingTemplate
                      ? "Update"
                      : "Create"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}