import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Brain,
  Shield,
  Lock,
  Plus,
  Search,
  AlertTriangle,
  Eye,
  Zap,
  Bot,
  Settings,
  Filter,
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
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useTenant } from "@/contexts/tenant-context";

interface GenAISecurityPolicy {
  id: string;
  tenantId: string;
  name: string;
  description: string;
  policyType: string;
  scope: string;
  enforcementMode: string;
  status: string;
  riskLevel: string;
  rules: any;
  allowedModels: string;
  blockedPromptPatterns: string;
  requiredOutputFilters: string;
  maxTokenLimit: number | null;
  dataClassificationRestrictions: string;
  auditLogging: boolean;
  humanReviewRequired: boolean;
  createdAt: string;
  updatedAt: string;
}

const policyTypes = [
  { value: "prompt_filtering", label: "Prompt Filtering" },
  { value: "response_filtering", label: "Response Filtering" },
  { value: "model_access", label: "Model Access" },
  { value: "data_protection", label: "Data Protection" },
  { value: "output_validation", label: "Output Validation" },
  { value: "usage_monitoring", label: "Usage Monitoring" },
];

const scopes = [
  { value: "organization", label: "Organization" },
  { value: "department", label: "Department" },
  { value: "project", label: "Project" },
  { value: "model_specific", label: "Model Specific" },
];

const enforcementModes = [
  { value: "block", label: "Block" },
  { value: "warn", label: "Warn" },
  { value: "log", label: "Log" },
  { value: "allow", label: "Allow" },
];

const statuses = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "draft", label: "Draft" },
];

const riskLevels = [
  { value: "critical", label: "Critical" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

const formSchema = z.object({
  name: z.string().min(1, "Name is required"),
  description: z.string().optional().default(""),
  policyType: z.string().min(1, "Policy type is required"),
  scope: z.string().min(1, "Scope is required"),
  enforcementMode: z.string().min(1, "Enforcement mode is required"),
  status: z.string().min(1, "Status is required"),
  riskLevel: z.string().min(1, "Risk level is required"),
  rules: z.string().optional().default(""),
  allowedModels: z.string().optional().default(""),
  blockedPromptPatterns: z.string().optional().default(""),
  requiredOutputFilters: z.string().optional().default(""),
  maxTokenLimit: z.coerce.number().optional(),
  dataClassificationRestrictions: z.string().optional().default(""),
  auditLogging: z.boolean().default(true),
  humanReviewRequired: z.boolean().default(false),
});
type FormValues = z.infer<typeof formSchema>;

function getRiskLevelColor(level: string): string {
  switch (level) {
    case "critical": return "text-red-600 dark:text-red-400";
    case "high": return "text-orange-600 dark:text-orange-400";
    case "medium": return "text-yellow-600 dark:text-yellow-400";
    case "low": return "text-green-600 dark:text-green-400";
    default: return "text-muted-foreground";
  }
}

function getRiskBadgeVariant(level: string): "default" | "secondary" | "destructive" | "outline" {
  switch (level) {
    case "critical": return "destructive";
    case "high": return "destructive";
    case "medium": return "secondary";
    case "low": return "outline";
    default: return "secondary";
  }
}

function getRiskBadgeClass(level: string): string {
  switch (level) {
    case "critical": return "bg-red-600 text-white";
    case "high": return "bg-orange-500 text-white";
    case "medium": return "bg-yellow-500 text-black dark:text-black";
    case "low": return "bg-green-600 text-white";
    default: return "";
  }
}

function getStatusBadgeVariant(status: string): "default" | "secondary" | "destructive" | "outline" {
  switch (status) {
    case "active": return "default";
    case "inactive": return "destructive";
    case "draft": return "secondary";
    default: return "secondary";
  }
}

function getEnforcementIcon(mode: string) {
  switch (mode) {
    case "block": return <Lock className="h-3.5 w-3.5" />;
    case "warn": return <AlertTriangle className="h-3.5 w-3.5" />;
    case "log": return <Eye className="h-3.5 w-3.5" />;
    case "allow": return <Zap className="h-3.5 w-3.5" />;
    default: return null;
  }
}

function getPolicyTypeLabel(value: string): string {
  return policyTypes.find((t) => t.value === value)?.label || value;
}

function getScopeLabel(value: string): string {
  return scopes.find((s) => s.value === value)?.label || value;
}

function getEnforcementLabel(value: string): string {
  return enforcementModes.find((e) => e.value === value)?.label || value;
}

function getRiskLabel(value: string): string {
  return riskLevels.find((r) => r.value === value)?.label || value;
}

function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return "-";
  return new Date(dateStr).toLocaleDateString();
}

export default function GenAISecurityPage() {
  const { currentTenantId } = useTenant();
  const { toast } = useToast();

  const [searchQuery, setSearchQuery] = useState("");
  const [filterPolicyType, setFilterPolicyType] = useState("all");
  const [filterRiskLevel, setFilterRiskLevel] = useState("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<GenAISecurityPolicy | null>(null);
  const [selectedPolicy, setSelectedPolicy] = useState<GenAISecurityPolicy | null>(null);

  const { data: policies = [], isLoading } = useQuery<GenAISecurityPolicy[]>({
    queryKey: ["/api/genai-security-policies", currentTenantId],
  });

  const createMutation = useMutation({
    mutationFn: async (data: FormValues) => {
      let parsedRules = null;
      if (data.rules) {
        try {
          parsedRules = JSON.parse(data.rules);
        } catch {
          parsedRules = null;
        }
      }
      return apiRequest("POST", "/api/genai-security-policies", {
        ...data,
        rules: parsedRules,
        maxTokenLimit: data.maxTokenLimit || null,
        tenantId: currentTenantId,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/genai-security-policies"] });
      setIsDialogOpen(false);
      setEditingPolicy(null);
      form.reset();
      toast({ title: "Policy created successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to create policy", description: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: FormValues }) => {
      let parsedRules = null;
      if (data.rules) {
        try {
          parsedRules = JSON.parse(data.rules);
        } catch {
          parsedRules = null;
        }
      }
      return apiRequest("PATCH", `/api/genai-security-policies/${id}`, {
        ...data,
        rules: parsedRules,
        maxTokenLimit: data.maxTokenLimit || null,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/genai-security-policies"] });
      setIsDialogOpen(false);
      setEditingPolicy(null);
      form.reset();
      toast({ title: "Policy updated successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to update policy", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/genai-security-policies/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/genai-security-policies"] });
      toast({ title: "Policy deleted successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to delete policy", description: error.message, variant: "destructive" });
    },
  });

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      description: "",
      policyType: "",
      scope: "",
      enforcementMode: "",
      status: "draft",
      riskLevel: "",
      rules: "",
      allowedModels: "",
      blockedPromptPatterns: "",
      requiredOutputFilters: "",
      maxTokenLimit: undefined,
      dataClassificationRestrictions: "",
      auditLogging: true,
      humanReviewRequired: false,
    },
  });

  const filteredPolicies = useMemo(() => {
    return policies.filter((p) => {
      const matchesSearch =
        !searchQuery ||
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.description?.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesType = filterPolicyType === "all" || p.policyType === filterPolicyType;
      const matchesRisk = filterRiskLevel === "all" || p.riskLevel === filterRiskLevel;
      return matchesSearch && matchesType && matchesRisk;
    });
  }, [policies, searchQuery, filterPolicyType, filterRiskLevel]);

  const activePolicies = policies.filter((p) => p.status === "active");
  const uniqueModels = new Set(
    policies
      .filter((p) => p.allowedModels)
      .flatMap((p) => p.allowedModels.split(",").map((m) => m.trim()))
      .filter(Boolean)
  );
  const violations = policies.filter((p) => p.riskLevel === "critical" || p.riskLevel === "high");

  function openCreateDialog() {
    setEditingPolicy(null);
    form.reset({
      name: "",
      description: "",
      policyType: "",
      scope: "",
      enforcementMode: "",
      status: "draft",
      riskLevel: "",
      rules: "",
      allowedModels: "",
      blockedPromptPatterns: "",
      requiredOutputFilters: "",
      maxTokenLimit: undefined,
      dataClassificationRestrictions: "",
      auditLogging: true,
      humanReviewRequired: false,
    });
    setIsDialogOpen(true);
  }

  function openEditDialog(policy: GenAISecurityPolicy) {
    setEditingPolicy(policy);
    form.reset({
      name: policy.name,
      description: policy.description || "",
      policyType: policy.policyType,
      scope: policy.scope,
      enforcementMode: policy.enforcementMode,
      status: policy.status,
      riskLevel: policy.riskLevel,
      rules: policy.rules ? JSON.stringify(policy.rules, null, 2) : "",
      allowedModels: policy.allowedModels || "",
      blockedPromptPatterns: policy.blockedPromptPatterns || "",
      requiredOutputFilters: policy.requiredOutputFilters || "",
      maxTokenLimit: policy.maxTokenLimit ?? undefined,
      dataClassificationRestrictions: policy.dataClassificationRestrictions || "",
      auditLogging: policy.auditLogging ?? true,
      humanReviewRequired: policy.humanReviewRequired ?? false,
    });
    setIsDialogOpen(true);
  }

  function onSubmit(data: FormValues) {
    if (editingPolicy) {
      updateMutation.mutate({ id: editingPolicy.id, data });
    } else {
      createMutation.mutate(data);
    }
  }

  return (
    <div className="p-6 space-y-6" data-testid="page-genai-security">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-page-title">GenAI Security Controls</h1>
          <p className="text-sm text-muted-foreground">
            Manage security policies for generative AI models, prompt filtering, and output validation
          </p>
        </div>
        <Button onClick={openCreateDialog} data-testid="button-create-policy">
          <Plus className="h-4 w-4 mr-2" /> Create Policy
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card data-testid="card-total-policies">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Policies</CardTitle>
            <Shield className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <div className="text-2xl font-bold" data-testid="text-total-policies">{policies.length}</div>
            )}
          </CardContent>
        </Card>

        <Card data-testid="card-active-policies">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active Policies</CardTitle>
            <Zap className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <div className="text-2xl font-bold" data-testid="text-active-policies">{activePolicies.length}</div>
            )}
          </CardContent>
        </Card>

        <Card data-testid="card-models-governed">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Models Governed</CardTitle>
            <Bot className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <div className="text-2xl font-bold" data-testid="text-models-governed">{uniqueModels.size}</div>
            )}
          </CardContent>
        </Card>

        <Card data-testid="card-policy-violations">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Policy Violations</CardTitle>
            <AlertTriangle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <Skeleton className="h-8 w-16" />
            ) : (
              <div className="text-2xl font-bold" data-testid="text-policy-violations">{violations.length}</div>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search policies..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
            data-testid="input-search"
          />
        </div>
        <Select value={filterPolicyType} onValueChange={setFilterPolicyType}>
          <SelectTrigger className="w-[180px]" data-testid="select-filter-policy-type">
            <Filter className="h-4 w-4 mr-2" />
            <SelectValue placeholder="Policy Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            {policyTypes.map((t) => (
              <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterRiskLevel} onValueChange={setFilterRiskLevel}>
          <SelectTrigger className="w-[160px]" data-testid="select-filter-risk-level">
            <AlertTriangle className="h-4 w-4 mr-2" />
            <SelectValue placeholder="Risk Level" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Levels</SelectItem>
            {riskLevels.map((r) => (
              <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          {isLoading ? (
            <div className="p-6 space-y-3">
              {[1, 2, 3, 4, 5].map((i) => (
                <Skeleton key={i} className="h-12 w-full" />
              ))}
            </div>
          ) : filteredPolicies.length === 0 ? (
            <div className="p-12 text-center text-muted-foreground" data-testid="text-empty-state">
              <Brain className="h-12 w-12 mx-auto mb-4 opacity-50" />
              <p className="text-lg font-medium">No policies found</p>
              <p className="text-sm">Create your first GenAI security policy to get started</p>
            </div>
          ) : (
            <Table data-testid="table-policies">
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Policy Type</TableHead>
                  <TableHead>Scope</TableHead>
                  <TableHead>Enforcement</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Risk Level</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPolicies.map((policy) => (
                  <TableRow
                    key={policy.id}
                    className="cursor-pointer"
                    data-testid={`row-policy-${policy.id}`}
                    onClick={() => setSelectedPolicy(policy)}
                  >
                    <TableCell className="font-medium" data-testid={`text-policy-name-${policy.id}`}>
                      {policy.name}
                    </TableCell>
                    <TableCell data-testid={`text-policy-type-${policy.id}`}>
                      <Badge variant="outline">{getPolicyTypeLabel(policy.policyType)}</Badge>
                    </TableCell>
                    <TableCell data-testid={`text-policy-scope-${policy.id}`}>
                      {getScopeLabel(policy.scope)}
                    </TableCell>
                    <TableCell data-testid={`text-enforcement-${policy.id}`}>
                      <div className="flex items-center gap-1.5">
                        {getEnforcementIcon(policy.enforcementMode)}
                        <span>{getEnforcementLabel(policy.enforcementMode)}</span>
                      </div>
                    </TableCell>
                    <TableCell data-testid={`badge-status-${policy.id}`}>
                      <Badge variant={getStatusBadgeVariant(policy.status)}>
                        {policy.status}
                      </Badge>
                    </TableCell>
                    <TableCell data-testid={`badge-risk-${policy.id}`}>
                      <Badge className={getRiskBadgeClass(policy.riskLevel)}>
                        {getRiskLabel(policy.riskLevel)}
                      </Badge>
                    </TableCell>
                    <TableCell data-testid={`text-created-${policy.id}`}>
                      {formatDate(policy.createdAt)}
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={(e) => { e.stopPropagation(); openEditDialog(policy); }}
                          data-testid={`button-edit-${policy.id}`}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          size="icon"
                          variant="ghost"
                          onClick={(e) => { e.stopPropagation(); deleteMutation.mutate(policy.id); }}
                          data-testid={`button-delete-${policy.id}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={(open) => { setIsDialogOpen(open); if (!open) setEditingPolicy(null); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="dialog-policy">
          <DialogHeader>
            <DialogTitle data-testid="text-dialog-title">
              {editingPolicy ? "Edit Policy" : "Create GenAI Security Policy"}
            </DialogTitle>
            <DialogDescription>
              {editingPolicy ? "Update the security policy configuration." : "Define a new security policy for generative AI usage."}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Name</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Policy name" data-testid="input-name" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="policyType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Policy Type</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-policy-type">
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {policyTypes.map((t) => (
                            <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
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
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea {...field} placeholder="Policy description" data-testid="input-description" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="scope"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Scope</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-scope">
                            <SelectValue placeholder="Select scope" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {scopes.map((s) => (
                            <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="enforcementMode"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Enforcement Mode</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-enforcement-mode">
                            <SelectValue placeholder="Select mode" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {enforcementModes.map((e) => (
                            <SelectItem key={e.value} value={e.value}>{e.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="status"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Status</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-status">
                            <SelectValue placeholder="Select status" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {statuses.map((s) => (
                            <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="riskLevel"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Risk Level</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-risk-level">
                            <SelectValue placeholder="Select risk level" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {riskLevels.map((r) => (
                            <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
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
                name="rules"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Rules (JSON)</FormLabel>
                    <FormControl>
                      <Textarea {...field} placeholder='{"key": "value"}' className="font-mono text-sm" data-testid="input-rules" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="allowedModels"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Allowed Models</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="gpt-4, claude-3, gemini-pro" data-testid="input-allowed-models" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="blockedPromptPatterns"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Blocked Prompt Patterns (one per line)</FormLabel>
                    <FormControl>
                      <Textarea {...field} placeholder="Pattern 1&#10;Pattern 2" data-testid="input-blocked-patterns" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="requiredOutputFilters"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Required Output Filters</FormLabel>
                    <FormControl>
                      <Textarea {...field} placeholder="Filter descriptions" data-testid="input-output-filters" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="maxTokenLimit"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Max Token Limit</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          {...field}
                          value={field.value ?? ""}
                          onChange={(e) => field.onChange(e.target.value ? Number(e.target.value) : undefined)}
                          placeholder="4096"
                          data-testid="input-max-token-limit"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="dataClassificationRestrictions"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Data Classification Restrictions</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="confidential, restricted" data-testid="input-data-classification" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="auditLogging"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-md border p-3">
                      <FormLabel className="cursor-pointer">Audit Logging</FormLabel>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          data-testid="switch-audit-logging"
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="humanReviewRequired"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-md border p-3">
                      <FormLabel className="cursor-pointer">Human Review Required</FormLabel>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          data-testid="switch-human-review"
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)} data-testid="button-cancel">
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createMutation.isPending || updateMutation.isPending}
                  data-testid="button-submit"
                >
                  {(createMutation.isPending || updateMutation.isPending) ? "Saving..." : editingPolicy ? "Update Policy" : "Create Policy"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Sheet open={!!selectedPolicy} onOpenChange={(open) => { if (!open) setSelectedPolicy(null); }}>
        <SheetContent className="w-full sm:max-w-lg overflow-y-auto" data-testid="sheet-policy-details">
          <SheetHeader>
            <SheetTitle data-testid="text-sheet-title">{selectedPolicy?.name}</SheetTitle>
            <SheetDescription>{selectedPolicy?.description || "No description provided"}</SheetDescription>
          </SheetHeader>
          {selectedPolicy && (
            <div className="mt-6 space-y-6">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Policy Type</p>
                  <Badge variant="outline" data-testid="detail-policy-type">
                    {getPolicyTypeLabel(selectedPolicy.policyType)}
                  </Badge>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Scope</p>
                  <p className="text-sm font-medium" data-testid="detail-scope">{getScopeLabel(selectedPolicy.scope)}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Enforcement Mode</p>
                  <div className="flex items-center gap-1.5" data-testid="detail-enforcement">
                    {getEnforcementIcon(selectedPolicy.enforcementMode)}
                    <span className="text-sm font-medium">{getEnforcementLabel(selectedPolicy.enforcementMode)}</span>
                  </div>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Status</p>
                  <Badge variant={getStatusBadgeVariant(selectedPolicy.status)} data-testid="detail-status">
                    {selectedPolicy.status}
                  </Badge>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Risk Level</p>
                  <Badge className={getRiskBadgeClass(selectedPolicy.riskLevel)} data-testid="detail-risk-level">
                    {getRiskLabel(selectedPolicy.riskLevel)}
                  </Badge>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground mb-1">Created</p>
                  <p className="text-sm font-medium" data-testid="detail-created">{formatDate(selectedPolicy.createdAt)}</p>
                </div>
              </div>

              <div className="space-y-4">
                {selectedPolicy.allowedModels && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Allowed Models</p>
                    <div className="flex flex-wrap gap-1.5" data-testid="detail-allowed-models">
                      {selectedPolicy.allowedModels.split(",").map((model, i) => (
                        <Badge key={i} variant="outline">{model.trim()}</Badge>
                      ))}
                    </div>
                  </div>
                )}

                {selectedPolicy.blockedPromptPatterns && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Blocked Prompt Patterns</p>
                    <div className="space-y-1" data-testid="detail-blocked-patterns">
                      {selectedPolicy.blockedPromptPatterns.split("\n").filter(Boolean).map((pattern, i) => (
                        <p key={i} className="text-sm font-mono bg-muted/50 rounded-md px-2 py-1">{pattern}</p>
                      ))}
                    </div>
                  </div>
                )}

                {selectedPolicy.requiredOutputFilters && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Required Output Filters</p>
                    <p className="text-sm" data-testid="detail-output-filters">{selectedPolicy.requiredOutputFilters}</p>
                  </div>
                )}

                {selectedPolicy.maxTokenLimit && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Max Token Limit</p>
                    <p className="text-sm font-medium" data-testid="detail-max-tokens">{selectedPolicy.maxTokenLimit.toLocaleString()}</p>
                  </div>
                )}

                {selectedPolicy.dataClassificationRestrictions && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Data Classification Restrictions</p>
                    <p className="text-sm" data-testid="detail-data-classification">{selectedPolicy.dataClassificationRestrictions}</p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-4">
                  <div className="flex items-center justify-between rounded-md border p-3">
                    <span className="text-sm">Audit Logging</span>
                    <Badge variant={selectedPolicy.auditLogging ? "default" : "secondary"} data-testid="detail-audit-logging">
                      {selectedPolicy.auditLogging ? "Enabled" : "Disabled"}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between rounded-md border p-3">
                    <span className="text-sm">Human Review</span>
                    <Badge variant={selectedPolicy.humanReviewRequired ? "default" : "secondary"} data-testid="detail-human-review">
                      {selectedPolicy.humanReviewRequired ? "Required" : "Not Required"}
                    </Badge>
                  </div>
                </div>

                {selectedPolicy.rules && (
                  <div>
                    <p className="text-xs text-muted-foreground mb-1">Rules</p>
                    <pre className="text-xs font-mono bg-muted/50 rounded-md p-3 overflow-x-auto" data-testid="detail-rules">
                      {JSON.stringify(selectedPolicy.rules, null, 2)}
                    </pre>
                  </div>
                )}
              </div>

              <div className="flex gap-2 pt-4 border-t">
                <Button
                  variant="outline"
                  onClick={() => { setSelectedPolicy(null); openEditDialog(selectedPolicy); }}
                  data-testid="button-sheet-edit"
                >
                  <Edit className="h-4 w-4 mr-2" /> Edit Policy
                </Button>
                <Button
                  variant="destructive"
                  onClick={() => { deleteMutation.mutate(selectedPolicy.id); setSelectedPolicy(null); }}
                  data-testid="button-sheet-delete"
                >
                  <Trash2 className="h-4 w-4 mr-2" /> Delete
                </Button>
              </div>
            </div>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
