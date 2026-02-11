import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useTenant } from "@/hooks/use-tenant";
import { useToast } from "@/hooks/use-toast";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Brain, Shield, AlertTriangle, Plus, Search, Bot, Lock, Eye, Zap, Filter } from "lucide-react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";

const policyTypes = [
  { value: "prompt_filtering", label: "Prompt Filtering" },
  { value: "response_filtering", label: "Response Filtering" },
  { value: "model_governance", label: "Model Governance" },
  { value: "data_protection", label: "Data Protection" },
  { value: "access_control", label: "Access Control" },
  { value: "audit_logging", label: "Audit Logging" },
  { value: "bias_detection", label: "Bias Detection" },
  { value: "hallucination_prevention", label: "Hallucination Prevention" },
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

const statusOptions = [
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

const enforcementBadgeColors: Record<string, string> = {
  block: "bg-red-500/15 text-red-600 dark:text-red-400 border-red-500/30",
  warn: "bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30",
  log: "bg-blue-500/15 text-blue-600 dark:text-blue-400 border-blue-500/30",
  allow: "bg-green-500/15 text-green-600 dark:text-green-400 border-green-500/30",
};

const statusBadgeColors: Record<string, string> = {
  active: "bg-green-500/15 text-green-600 dark:text-green-400 border-green-500/30",
  inactive: "bg-gray-500/15 text-gray-600 dark:text-gray-400 border-gray-500/30",
  draft: "bg-yellow-500/15 text-yellow-600 dark:text-yellow-400 border-yellow-500/30",
};

const policyTypeLabels: Record<string, string> = Object.fromEntries(policyTypes.map(p => [p.value, p.label]));

const formSchema = z.object({
  name: z.string().min(1, "Name is required"),
  description: z.string().optional(),
  policyType: z.string().min(1, "Policy type is required"),
  scope: z.string().min(1, "Scope is required"),
  enforcementMode: z.string().min(1, "Enforcement mode is required"),
  rules: z.string().optional(),
  targetModels: z.string().optional(),
  exemptions: z.string().optional(),
  status: z.string().min(1, "Status is required"),
  riskLevel: z.string().min(1, "Risk level is required"),
  complianceMapping: z.string().optional(),
  reviewSchedule: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

export default function GenAISecurityPage() {
  const { tenantId } = useTenant();
  const { toast } = useToast();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingPolicy, setEditingPolicy] = useState<any | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterPolicyType, setFilterPolicyType] = useState("all");
  const [filterEnforcement, setFilterEnforcement] = useState("all");

  const { data: policies = [], isLoading } = useQuery<any[]>({
    queryKey: ["/api/genai-security-policies"],
    queryFn: async () => {
      const res = await fetch("/api/genai-security-policies", {
        headers: { "x-tenant-id": tenantId },
        credentials: "include",
      });
      if (!res.ok) throw new Error("Failed to fetch policies");
      return res.json();
    },
    enabled: !!tenantId,
  });

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      description: "",
      policyType: "",
      scope: "organization",
      enforcementMode: "log",
      rules: "",
      targetModels: "",
      exemptions: "",
      status: "draft",
      riskLevel: "medium",
      complianceMapping: "",
      reviewSchedule: "",
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: FormValues) => {
      let rulesJson = null;
      if (data.rules) {
        try { rulesJson = JSON.parse(data.rules); } catch { rulesJson = data.rules; }
      }
      const res = await apiRequest("POST", "/api/genai-security-policies", {
        ...data,
        rules: rulesJson,
        tenantId,
      });
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Policy Created", description: "GenAI security policy has been created" });
      setDialogOpen(false);
      form.reset();
      queryClient.invalidateQueries({ queryKey: ["/api/genai-security-policies"] });
    },
    onError: (error: any) => {
      toast({ title: "Creation Failed", description: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: FormValues }) => {
      let rulesJson = null;
      if (data.rules) {
        try { rulesJson = JSON.parse(data.rules); } catch { rulesJson = data.rules; }
      }
      const res = await apiRequest("PATCH", `/api/genai-security-policies/${id}`, {
        ...data,
        rules: rulesJson,
      });
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Policy Updated", description: "GenAI security policy has been updated" });
      setDialogOpen(false);
      setEditingPolicy(null);
      form.reset();
      queryClient.invalidateQueries({ queryKey: ["/api/genai-security-policies"] });
    },
    onError: (error: any) => {
      toast({ title: "Update Failed", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      await apiRequest("DELETE", `/api/genai-security-policies/${id}`);
    },
    onSuccess: () => {
      toast({ title: "Policy Deleted", description: "GenAI security policy has been removed" });
      queryClient.invalidateQueries({ queryKey: ["/api/genai-security-policies"] });
    },
    onError: (error: any) => {
      toast({ title: "Deletion Failed", description: error.message, variant: "destructive" });
    },
  });

  const handleOpenCreate = () => {
    setEditingPolicy(null);
    form.reset({
      name: "",
      description: "",
      policyType: "",
      scope: "organization",
      enforcementMode: "log",
      rules: "",
      targetModels: "",
      exemptions: "",
      status: "draft",
      riskLevel: "medium",
      complianceMapping: "",
      reviewSchedule: "",
    });
    setDialogOpen(true);
  };

  const handleOpenEdit = (policy: any) => {
    setEditingPolicy(policy);
    form.reset({
      name: policy.name || "",
      description: policy.description || "",
      policyType: policy.policyType || "",
      scope: policy.scope || "organization",
      enforcementMode: policy.enforcementMode || "log",
      rules: policy.rules ? JSON.stringify(policy.rules, null, 2) : "",
      targetModels: policy.targetModels || "",
      exemptions: policy.exemptions || "",
      status: policy.status || "draft",
      riskLevel: policy.riskLevel || "medium",
      complianceMapping: policy.complianceMapping || "",
      reviewSchedule: policy.reviewSchedule || "",
    });
    setDialogOpen(true);
  };

  const onSubmit = (values: FormValues) => {
    if (editingPolicy) {
      updateMutation.mutate({ id: editingPolicy.id, data: values });
    } else {
      createMutation.mutate(values);
    }
  };

  const filteredPolicies = useMemo(() => {
    return policies.filter((p: any) => {
      const matchesSearch = !searchQuery || p.name?.toLowerCase().includes(searchQuery.toLowerCase()) || p.description?.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesType = filterPolicyType === "all" || p.policyType === filterPolicyType;
      const matchesEnforcement = filterEnforcement === "all" || p.enforcementMode === filterEnforcement;
      return matchesSearch && matchesType && matchesEnforcement;
    });
  }, [policies, searchQuery, filterPolicyType, filterEnforcement]);

  const stats = useMemo(() => {
    const totalPolicies = policies.length;
    const activePolicies = policies.filter((p: any) => p.status === "active" || p.isActive).length;
    const modelsGoverned = new Set(policies.flatMap((p: any) => (p.targetModels || "").split(",").map((m: string) => m.trim()).filter(Boolean))).size;
    const monthViolations = policies.reduce((sum: number, p: any) => sum + (p.violations || 0), 0);
    return { totalPolicies, activePolicies, modelsGoverned, monthViolations };
  }, [policies]);

  const chartData = useMemo(() => {
    const counts: Record<string, number> = {};
    policyTypes.forEach(pt => { counts[pt.value] = 0; });
    policies.forEach((p: any) => {
      if (counts[p.policyType] !== undefined) {
        counts[p.policyType]++;
      }
    });
    return policyTypes.map(pt => ({
      name: pt.label,
      count: counts[pt.value],
    }));
  }, [policies]);

  if (isLoading) {
    return (
      <div className="p-6 space-y-6" data-testid="loading-skeleton">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map(i => (
            <Card key={i}><CardContent className="p-6"><Skeleton className="h-20 w-full" /></CardContent></Card>
          ))}
        </div>
        <Card><CardContent className="p-6"><Skeleton className="h-64 w-full" /></CardContent></Card>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6" data-testid="genai-security-page">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold flex items-center gap-2" data-testid="text-page-title">
            <Brain className="h-6 w-6" />
            GenAI Security Controls
          </h1>
          <p className="text-sm text-muted-foreground mt-1" data-testid="text-page-description">
            Manage security policies for generative AI models and applications
          </p>
        </div>
        <Button onClick={handleOpenCreate} data-testid="button-create-policy">
          <Plus className="h-4 w-4 mr-2" />
          Create Policy
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card data-testid="card-total-policies">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total AI Policies</CardTitle>
            <Shield className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="stat-total-policies">{stats.totalPolicies}</div>
          </CardContent>
        </Card>
        <Card data-testid="card-active-policies">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Policies</CardTitle>
            <Zap className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="stat-active-policies">{stats.activePolicies}</div>
          </CardContent>
        </Card>
        <Card data-testid="card-models-governed">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Models Governed</CardTitle>
            <Bot className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="stat-models-governed">{stats.modelsGoverned}</div>
          </CardContent>
        </Card>
        <Card data-testid="card-violations">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Policy Violations (This Month)</CardTitle>
            <AlertTriangle className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="stat-violations">{stats.monthViolations}</div>
          </CardContent>
        </Card>
      </div>

      <Card data-testid="card-policy-distribution">
        <CardHeader>
          <CardTitle className="text-base">Policy Type Distribution</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 5, right: 20, left: 0, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} angle={-20} textAnchor="end" height={60} className="fill-muted-foreground" />
                <YAxis allowDecimals={false} className="fill-muted-foreground" />
                <Tooltip contentStyle={{ backgroundColor: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: "6px", color: "hsl(var(--foreground))" }} />
                <Bar dataKey="count" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </CardContent>
      </Card>

      <Card data-testid="card-policies-table">
        <CardHeader>
          <CardTitle className="text-base">GenAI Security Policies</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[200px]">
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
                {policyTypes.map(pt => (
                  <SelectItem key={pt.value} value={pt.value}>{pt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={filterEnforcement} onValueChange={setFilterEnforcement}>
              <SelectTrigger className="w-[180px]" data-testid="select-filter-enforcement">
                <Lock className="h-4 w-4 mr-2" />
                <SelectValue placeholder="Enforcement" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Modes</SelectItem>
                {enforcementModes.map(em => (
                  <SelectItem key={em.value} value={em.value}>{em.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Policy Type</TableHead>
                  <TableHead>Scope</TableHead>
                  <TableHead>Enforcement</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Target Models</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredPolicies.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center py-8 text-muted-foreground" data-testid="text-no-policies">
                      No policies found. Create your first GenAI security policy.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredPolicies.map((policy: any) => (
                    <TableRow key={policy.id} data-testid={`row-policy-${policy.id}`}>
                      <TableCell className="font-medium" data-testid={`text-policy-name-${policy.id}`}>{policy.name}</TableCell>
                      <TableCell data-testid={`text-policy-type-${policy.id}`}>
                        <Badge variant="secondary" className="text-xs">
                          {policyTypeLabels[policy.policyType] || policy.policyType}
                        </Badge>
                      </TableCell>
                      <TableCell data-testid={`text-policy-scope-${policy.id}`}>
                        {scopes.find(s => s.value === policy.scope)?.label || policy.scope || "Organization"}
                      </TableCell>
                      <TableCell data-testid={`badge-enforcement-${policy.id}`}>
                        <Badge variant="outline" className={enforcementBadgeColors[policy.enforcementMode] || ""}>
                          {enforcementModes.find(e => e.value === policy.enforcementMode)?.label || policy.enforcementMode || "Log"}
                        </Badge>
                      </TableCell>
                      <TableCell data-testid={`badge-status-${policy.id}`}>
                        <Badge variant="outline" className={statusBadgeColors[policy.status] || ""}>
                          {statusOptions.find(s => s.value === policy.status)?.label || policy.status || "Draft"}
                        </Badge>
                      </TableCell>
                      <TableCell className="max-w-[150px] truncate" data-testid={`text-target-models-${policy.id}`}>
                        {policy.targetModels || "-"}
                      </TableCell>
                      <TableCell data-testid={`text-created-${policy.id}`}>
                        {policy.createdAt ? new Date(policy.createdAt).toLocaleDateString() : "-"}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button variant="ghost" size="sm" onClick={() => handleOpenEdit(policy)} data-testid={`button-edit-${policy.id}`}>
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => deleteMutation.mutate(policy.id)} data-testid={`button-delete-${policy.id}`}>
                            <AlertTriangle className="h-4 w-4" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="dialog-policy-form">
          <DialogHeader>
            <DialogTitle data-testid="text-dialog-title">
              {editingPolicy ? "Edit GenAI Security Policy" : "Create GenAI Security Policy"}
            </DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField control={form.control} name="name" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Name</FormLabel>
                    <FormControl>
                      <Input placeholder="Policy name" {...field} data-testid="input-policy-name" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="policyType" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Policy Type</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-policy-type">
                          <SelectValue placeholder="Select type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {policyTypes.map(pt => (
                          <SelectItem key={pt.value} value={pt.value}>{pt.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="scope" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Scope</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-scope">
                          <SelectValue placeholder="Select scope" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {scopes.map(s => (
                          <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="enforcementMode" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Enforcement Mode</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-enforcement-mode">
                          <SelectValue placeholder="Select mode" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {enforcementModes.map(em => (
                          <SelectItem key={em.value} value={em.value}>{em.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="status" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Status</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-status">
                          <SelectValue placeholder="Select status" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {statusOptions.map(s => (
                          <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="riskLevel" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Risk Level</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger data-testid="select-risk-level">
                          <SelectValue placeholder="Select risk level" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {riskLevels.map(rl => (
                          <SelectItem key={rl.value} value={rl.value}>{rl.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>

              <FormField control={form.control} name="description" render={({ field }) => (
                <FormItem>
                  <FormLabel>Description</FormLabel>
                  <FormControl>
                    <Textarea placeholder="Policy description" {...field} data-testid="input-description" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <FormField control={form.control} name="rules" render={({ field }) => (
                <FormItem>
                  <FormLabel>Rules (JSON)</FormLabel>
                  <FormControl>
                    <Textarea placeholder='{"maxTokens": 4096, "blockedTopics": []}' className="font-mono text-sm" rows={4} {...field} data-testid="input-rules" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField control={form.control} name="targetModels" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Target Models</FormLabel>
                    <FormControl>
                      <Input placeholder="GPT-4, Claude, Gemini" {...field} data-testid="input-target-models" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="exemptions" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Exemptions</FormLabel>
                    <FormControl>
                      <Input placeholder="Exempt teams or users" {...field} data-testid="input-exemptions" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="complianceMapping" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Compliance Mapping</FormLabel>
                    <FormControl>
                      <Input placeholder="ISO 27001, SOC 2, NIST" {...field} data-testid="input-compliance-mapping" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
                <FormField control={form.control} name="reviewSchedule" render={({ field }) => (
                  <FormItem>
                    <FormLabel>Review Schedule</FormLabel>
                    <FormControl>
                      <Input placeholder="Quarterly, Monthly" {...field} data-testid="input-review-schedule" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )} />
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <Button type="button" variant="outline" onClick={() => setDialogOpen(false)} data-testid="button-cancel">
                  Cancel
                </Button>
                <Button type="submit" disabled={createMutation.isPending || updateMutation.isPending} data-testid="button-submit">
                  {(createMutation.isPending || updateMutation.isPending) ? "Saving..." : editingPolicy ? "Update Policy" : "Create Policy"}
                </Button>
              </div>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
