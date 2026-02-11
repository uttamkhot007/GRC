import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  BarChart3,
  CheckCircle,
  AlertTriangle,
  XCircle,
  Plus,
  Search,
  Database,
  Activity,
  Target,
  Gauge,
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
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useTenant } from "@/contexts/tenant-context";
import type { DataQualityRule } from "@shared/schema";

const ruleTypes = [
  { value: "completeness", label: "Completeness" },
  { value: "accuracy", label: "Accuracy" },
  { value: "consistency", label: "Consistency" },
  { value: "timeliness", label: "Timeliness" },
  { value: "uniqueness", label: "Uniqueness" },
  { value: "validity", label: "Validity" },
  { value: "integrity", label: "Integrity" },
];

const severityOptions = [
  { value: "critical", label: "Critical" },
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

const statusOptions = [
  { value: "active", label: "Active" },
  { value: "inactive", label: "Inactive" },
  { value: "draft", label: "Draft" },
];

const formSchema = z.object({
  name: z.string().min(1, "Name is required"),
  description: z.string().optional(),
  ruleType: z.string().min(1, "Rule type is required"),
  dataSource: z.string().optional(),
  tableName: z.string().optional(),
  columnName: z.string().optional(),
  checkQuery: z.string().optional(),
  expectedValue: z.string().optional(),
  threshold: z.coerce.number().min(0).max(100).default(95),
  severity: z.string().default("medium"),
  status: z.string().default("active"),
  schedule: z.string().optional(),
  alertOnFailure: z.boolean().default(false),
  alertRecipients: z.string().optional(),
  remediationSteps: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

function getScoreColor(score: number | null | undefined) {
  if (score == null) return "bg-muted";
  if (score > 90) return "bg-chart-2";
  if (score >= 70) return "bg-chart-3";
  return "bg-destructive";
}

function getScoreTextColor(score: number | null | undefined) {
  if (score == null) return "text-muted-foreground";
  if (score > 90) return "text-chart-2";
  if (score >= 70) return "text-chart-3";
  return "text-destructive";
}

function getSeverityVariant(severity: string) {
  switch (severity) {
    case "critical": return "destructive" as const;
    case "high": return "destructive" as const;
    case "medium": return "secondary" as const;
    case "low": return "outline" as const;
    default: return "secondary" as const;
  }
}

function getStatusVariant(isActive: boolean | null, status?: string) {
  if (status === "draft") return "outline" as const;
  if (isActive) return "default" as const;
  return "secondary" as const;
}

function CircularProgress({ value, size = 120 }: { value: number; size?: number }) {
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (value / 100) * circumference;
  const color = value > 90 ? "hsl(var(--chart-2))" : value >= 70 ? "hsl(var(--chart-3))" : "hsl(var(--destructive))";

  return (
    <div className="relative inline-flex items-center justify-center" data-testid="circular-progress-overall">
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="hsl(var(--muted))"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={strokeWidth}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          className="transition-all duration-700"
        />
      </svg>
      <div className="absolute flex flex-col items-center">
        <span className="text-2xl font-bold" data-testid="text-overall-score">{Math.round(value)}%</span>
        <span className="text-xs text-muted-foreground">Quality</span>
      </div>
    </div>
  );
}

export default function DataQualityPage() {
  const { currentTenantId } = useTenant();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [filterRuleType, setFilterRuleType] = useState("all");
  const [filterSeverity, setFilterSeverity] = useState("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<DataQualityRule | null>(null);

  const { data: rules = [], isLoading } = useQuery<DataQualityRule[]>({
    queryKey: ["/api/data-quality-rules", currentTenantId],
  });

  const createMutation = useMutation({
    mutationFn: async (data: FormValues) => {
      return apiRequest("POST", "/api/data-quality-rules", {
        name: data.name,
        description: data.description || null,
        dimension: data.ruleType,
        dataSource: data.dataSource || null,
        ruleExpression: data.checkQuery || null,
        threshold: data.threshold,
        severity: data.severity,
        isActive: data.status === "active",
        tenantId: currentTenantId,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/data-quality-rules"] });
      setIsDialogOpen(false);
      setEditingRule(null);
      form.reset();
      toast({ title: "Quality rule created successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to create rule", description: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: FormValues) => {
      return apiRequest("PATCH", `/api/data-quality-rules/${editingRule!.id}`, {
        name: data.name,
        description: data.description || null,
        dimension: data.ruleType,
        dataSource: data.dataSource || null,
        ruleExpression: data.checkQuery || null,
        threshold: data.threshold,
        severity: data.severity,
        isActive: data.status === "active",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/data-quality-rules"] });
      setIsDialogOpen(false);
      setEditingRule(null);
      form.reset();
      toast({ title: "Quality rule updated successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to update rule", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/data-quality-rules/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/data-quality-rules"] });
      toast({ title: "Quality rule deleted" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to delete rule", description: error.message, variant: "destructive" });
    },
  });

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      description: "",
      ruleType: "",
      dataSource: "",
      tableName: "",
      columnName: "",
      checkQuery: "",
      expectedValue: "",
      threshold: 95,
      severity: "medium",
      status: "active",
      schedule: "",
      alertOnFailure: false,
      alertRecipients: "",
      remediationSteps: "",
    },
  });

  const filteredRules = useMemo(() => {
    return rules.filter((rule) => {
      const matchesSearch =
        !searchQuery ||
        rule.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        rule.dataSource?.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesType = filterRuleType === "all" || rule.dimension === filterRuleType;
      const matchesSeverity = filterSeverity === "all" || rule.severity === filterSeverity;
      return matchesSearch && matchesType && matchesSeverity;
    });
  }, [rules, searchQuery, filterRuleType, filterSeverity]);

  const stats = useMemo(() => {
    const totalRules = rules.length;
    const activeRules = rules.filter((r) => r.isActive).length;
    const rulesWithScores = rules.filter((r) => r.lastScore != null);
    const avgScore =
      rulesWithScores.length > 0
        ? rulesWithScores.reduce((sum, r) => sum + (r.lastScore || 0), 0) / rulesWithScores.length
        : 0;
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const failedRules = rules.filter(
      (r) => r.lastScore != null && r.lastScore < (r.threshold || 95)
    ).length;
    return { totalRules, activeRules, avgScore, failedRules };
  }, [rules]);

  function openCreateDialog() {
    setEditingRule(null);
    form.reset({
      name: "",
      description: "",
      ruleType: "",
      dataSource: "",
      tableName: "",
      columnName: "",
      checkQuery: "",
      expectedValue: "",
      threshold: 95,
      severity: "medium",
      status: "active",
      schedule: "",
      alertOnFailure: false,
      alertRecipients: "",
      remediationSteps: "",
    });
    setIsDialogOpen(true);
  }

  function openEditDialog(rule: DataQualityRule) {
    setEditingRule(rule);
    form.reset({
      name: rule.name,
      description: rule.description || "",
      ruleType: rule.dimension || "",
      dataSource: rule.dataSource || "",
      tableName: "",
      columnName: "",
      checkQuery: rule.ruleExpression || "",
      expectedValue: "",
      threshold: rule.threshold || 95,
      severity: rule.severity || "medium",
      status: rule.isActive ? "active" : "inactive",
      schedule: "",
      alertOnFailure: false,
      alertRecipients: "",
      remediationSteps: "",
    });
    setIsDialogOpen(true);
  }

  function onSubmit(data: FormValues) {
    if (editingRule) {
      updateMutation.mutate(data);
    } else {
      createMutation.mutate(data);
    }
  }

  if (isLoading) {
    return (
      <div className="p-6 space-y-6" data-testid="loading-skeleton">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <Skeleton key={i} className="h-32 rounded-md" />
          ))}
        </div>
        <Skeleton className="h-96 rounded-md" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6" data-testid="page-data-quality">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-page-title">Data Quality Monitoring</h1>
          <p className="text-sm text-muted-foreground">
            Monitor and manage data quality rules across your organization
          </p>
        </div>
        <Button onClick={openCreateDialog} data-testid="button-create-rule">
          <Plus className="mr-2 h-4 w-4" />
          Create Rule
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="lg:col-span-1 flex flex-col items-center justify-center" data-testid="card-overall-score">
          <CardContent className="pt-6 flex flex-col items-center">
            <CircularProgress value={stats.avgScore} />
            <p className="text-sm text-muted-foreground mt-2">Overall Quality</p>
          </CardContent>
        </Card>

        <Card data-testid="card-total-rules">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Quality Rules</CardTitle>
            <Database className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-total-rules">{stats.totalRules}</div>
            <p className="text-xs text-muted-foreground">Defined rules</p>
          </CardContent>
        </Card>

        <Card data-testid="card-active-rules">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Rules</CardTitle>
            <CheckCircle className="h-4 w-4 text-chart-2" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-active-rules">{stats.activeRules}</div>
            <p className="text-xs text-muted-foreground">Currently monitoring</p>
          </CardContent>
        </Card>

        <Card data-testid="card-avg-score">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg Quality Score</CardTitle>
            <Gauge className="h-4 w-4 text-chart-1" />
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${getScoreTextColor(stats.avgScore)}`} data-testid="text-avg-score">
              {stats.avgScore > 0 ? `${stats.avgScore.toFixed(1)}%` : "N/A"}
            </div>
            <p className="text-xs text-muted-foreground">Across all rules</p>
          </CardContent>
        </Card>

        <Card data-testid="card-failed-rules">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Failed Rules</CardTitle>
            <XCircle className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-destructive" data-testid="text-failed-rules">{stats.failedRules}</div>
            <p className="text-xs text-muted-foreground">Below threshold</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 flex-wrap">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search rules..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
            data-testid="input-search"
          />
        </div>
        <Select value={filterRuleType} onValueChange={setFilterRuleType}>
          <SelectTrigger className="w-[180px]" data-testid="select-filter-rule-type">
            <SelectValue placeholder="Rule Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            {ruleTypes.map((t) => (
              <SelectItem key={t.value} value={t.value}>{t.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={filterSeverity} onValueChange={setFilterSeverity}>
          <SelectTrigger className="w-[180px]" data-testid="select-filter-severity">
            <SelectValue placeholder="Severity" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Severities</SelectItem>
            {severityOptions.map((s) => (
              <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card data-testid="card-rules-table">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Rule Type</TableHead>
                <TableHead>Data Source</TableHead>
                <TableHead>Quality Score</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Severity</TableHead>
                <TableHead>Last Checked</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="w-[80px]">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRules.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} className="text-center py-8 text-muted-foreground" data-testid="text-empty-state">
                    {rules.length === 0
                      ? "No quality rules defined yet. Create your first rule to get started."
                      : "No rules match your search criteria."}
                  </TableCell>
                </TableRow>
              ) : (
                filteredRules.map((rule) => {
                  const score = rule.lastScore;
                  const statusLabel = rule.isActive ? "Active" : "Inactive";
                  return (
                    <TableRow key={rule.id} data-testid={`row-rule-${rule.id}`}>
                      <TableCell className="font-medium" data-testid={`text-rule-name-${rule.id}`}>
                        {rule.name}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize" data-testid={`badge-rule-type-${rule.id}`}>
                          {rule.dimension || "N/A"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground" data-testid={`text-data-source-${rule.id}`}>
                        {rule.dataSource || "N/A"}
                      </TableCell>
                      <TableCell data-testid={`cell-quality-score-${rule.id}`}>
                        <div className="flex items-center gap-2 min-w-[120px]">
                          <div className="relative h-2 flex-1 rounded-full bg-secondary overflow-hidden" data-testid={`progress-score-${rule.id}`}>
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${score ?? 0}%`,
                                backgroundColor: score == null
                                  ? "hsl(var(--muted))"
                                  : score > 90
                                    ? "hsl(var(--chart-2))"
                                    : score >= 70
                                      ? "hsl(var(--chart-3))"
                                      : "hsl(var(--destructive))",
                              }}
                            />
                          </div>
                          <span className={`text-sm font-medium w-12 text-right ${getScoreTextColor(score)}`}>
                            {score != null ? `${score.toFixed(0)}%` : "N/A"}
                          </span>
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant={getStatusVariant(rule.isActive)} data-testid={`badge-status-${rule.id}`}>
                          {statusLabel}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={getSeverityVariant(rule.severity || "medium")} data-testid={`badge-severity-${rule.id}`}>
                          {rule.severity || "medium"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm" data-testid={`text-last-checked-${rule.id}`}>
                        {rule.lastRunAt
                          ? new Date(rule.lastRunAt).toLocaleDateString()
                          : "Never"}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-sm" data-testid={`text-created-${rule.id}`}>
                        {rule.createdAt
                          ? new Date(rule.createdAt).toLocaleDateString()
                          : "N/A"}
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => openEditDialog(rule)}
                            data-testid={`button-edit-rule-${rule.id}`}
                          >
                            <Edit className="h-4 w-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => deleteMutation.mutate(rule.id)}
                            data-testid={`button-delete-rule-${rule.id}`}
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
        </CardContent>
      </Card>

      <Dialog open={isDialogOpen} onOpenChange={(open) => { setIsDialogOpen(open); if (!open) setEditingRule(null); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto" data-testid="dialog-quality-rule">
          <DialogHeader>
            <DialogTitle data-testid="text-dialog-title">
              {editingRule ? "Edit Quality Rule" : "Create Quality Rule"}
            </DialogTitle>
            <DialogDescription>
              {editingRule
                ? "Update the data quality rule configuration."
                : "Define a new data quality rule to monitor your data assets."}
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
                        <Input {...field} placeholder="Rule name" data-testid="input-rule-name" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="ruleType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Rule Type</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-rule-type">
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {ruleTypes.map((t) => (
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
                      <Textarea {...field} placeholder="Describe the quality rule" data-testid="input-description" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="dataSource"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Data Source</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="e.g., customer_db" data-testid="input-data-source" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="tableName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Table Name</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="e.g., users" data-testid="input-table-name" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="columnName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Column Name</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="e.g., email" data-testid="input-column-name" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="checkQuery"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Check Query / Expression</FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        placeholder="SQL query or check expression"
                        className="font-mono text-sm"
                        data-testid="input-check-query"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <FormField
                  control={form.control}
                  name="expectedValue"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Expected Value</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="Expected result" data-testid="input-expected-value" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="threshold"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Threshold (%)</FormLabel>
                      <FormControl>
                        <Input {...field} type="number" min={0} max={100} data-testid="input-threshold" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="schedule"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Schedule</FormLabel>
                      <FormControl>
                        <Input {...field} placeholder="e.g., daily, hourly" data-testid="input-schedule" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="severity"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Severity</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-severity">
                            <SelectValue placeholder="Select severity" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {severityOptions.map((s) => (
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
                          {statusOptions.map((s) => (
                            <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>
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
                name="alertOnFailure"
                render={({ field }) => (
                  <FormItem className="flex items-center justify-between rounded-lg border p-4">
                    <div className="space-y-0.5">
                      <FormLabel className="text-base">Alert on Failure</FormLabel>
                      <p className="text-sm text-muted-foreground">
                        Send notifications when this rule fails
                      </p>
                    </div>
                    <FormControl>
                      <Switch
                        checked={field.value}
                        onCheckedChange={field.onChange}
                        data-testid="switch-alert-on-failure"
                      />
                    </FormControl>
                  </FormItem>
                )}
              />

              {form.watch("alertOnFailure") && (
                <FormField
                  control={form.control}
                  name="alertRecipients"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Alert Recipients</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder="Comma-separated emails"
                          data-testid="input-alert-recipients"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              )}

              <FormField
                control={form.control}
                name="remediationSteps"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Remediation Steps</FormLabel>
                    <FormControl>
                      <Textarea
                        {...field}
                        placeholder="Steps to remediate when this rule fails"
                        data-testid="input-remediation-steps"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <DialogFooter>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => { setIsDialogOpen(false); setEditingRule(null); }}
                  data-testid="button-cancel"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createMutation.isPending || updateMutation.isPending}
                  data-testid="button-submit-rule"
                >
                  {(createMutation.isPending || updateMutation.isPending) ? "Saving..." : editingRule ? "Update Rule" : "Create Rule"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
