import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Monitor,
  CheckCircle,
  XCircle,
  AlertTriangle,
  Plus,
  Search,
  Activity,
  Zap,
  Clock,
  Play,
  Pause,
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
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useTenant } from "@/contexts/tenant-context";

interface MonitoringRule {
  id: string;
  tenantId: string;
  name: string;
  description?: string;
  controlType: "automated" | "semi_automated" | "manual";
  dataSource: string;
  query?: string;
  expectedResult?: string;
  threshold?: number;
  checkFrequency: "real_time" | "hourly" | "daily" | "weekly" | "monthly";
  status: "active" | "inactive" | "paused";
  isActive: boolean;
  alertOnFailure: boolean;
  alertRecipients?: string;
  remediationSteps?: string;
  lastCheckAt?: string;
  passRate?: number;
  createdAt?: string;
}

interface MonitoringResult {
  id: string;
  ruleId: string;
  ruleName: string;
  status: "pass" | "fail" | "error" | "warning";
  executedAt: string;
  actualResult?: string;
  deviationPercentage?: number;
  details?: string;
}

const ruleFormSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  description: z.string().optional(),
  controlType: z.enum(["automated", "semi_automated", "manual"]),
  dataSource: z.string().min(1, "Data source is required"),
  query: z.string().optional(),
  expectedResult: z.string().optional(),
  threshold: z.coerce.number().min(0).max(100).optional(),
  checkFrequency: z.enum(["real_time", "hourly", "daily", "weekly", "monthly"]),
  isActive: z.boolean().default(true),
  alertOnFailure: z.boolean().default(false),
  alertRecipients: z.string().optional(),
  remediationSteps: z.string().optional(),
});

type RuleFormValues = z.infer<typeof ruleFormSchema>;

const controlTypeLabels: Record<string, string> = {
  automated: "Automated",
  semi_automated: "Semi-Automated",
  manual: "Manual",
};

const frequencyLabels: Record<string, string> = {
  real_time: "Real-time",
  hourly: "Hourly",
  daily: "Daily",
  weekly: "Weekly",
  monthly: "Monthly",
};

const statusStyles: Record<string, string> = {
  active: "bg-chart-2/15 text-chart-2 border-chart-2/30",
  inactive: "bg-muted text-muted-foreground border-muted",
  paused: "bg-chart-1/15 text-chart-1 border-chart-1/30",
};

const resultStatusStyles: Record<string, string> = {
  pass: "bg-chart-2/15 text-chart-2 border-chart-2/30",
  fail: "bg-destructive/15 text-destructive border-destructive/30",
  error: "bg-destructive/15 text-destructive border-destructive/30",
  warning: "bg-chart-1/15 text-chart-1 border-chart-1/30",
};

export default function ControlMonitoringPage() {
  const { toast } = useToast();
  const { currentTenantId } = useTenant();
  const [searchQuery, setSearchQuery] = useState("");
  const [filterControlType, setFilterControlType] = useState<string>("all");
  const [filterStatus, setFilterStatus] = useState<string>("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingRule, setEditingRule] = useState<MonitoringRule | null>(null);
  const [activeTab, setActiveTab] = useState("rules");

  const { data: rules = [], isLoading: rulesLoading } = useQuery<MonitoringRule[]>({
    queryKey: ["/api/control-monitoring-rules", currentTenantId],
  });

  const { data: results = [], isLoading: resultsLoading } = useQuery<MonitoringResult[]>({
    queryKey: ["/api/control-monitoring-results", currentTenantId],
  });

  const form = useForm<RuleFormValues>({
    resolver: zodResolver(ruleFormSchema),
    defaultValues: {
      name: "",
      description: "",
      controlType: "automated",
      dataSource: "",
      query: "",
      expectedResult: "",
      threshold: 95,
      checkFrequency: "daily",
      isActive: true,
      alertOnFailure: false,
      alertRecipients: "",
      remediationSteps: "",
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: RuleFormValues) => {
      return apiRequest("POST", "/api/control-monitoring-rules", {
        ...data,
        tenantId: currentTenantId,
        status: data.isActive ? "active" : "inactive",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/control-monitoring-rules"] });
      setIsDialogOpen(false);
      setEditingRule(null);
      form.reset();
      toast({ title: "Monitoring rule created successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to create rule", description: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: RuleFormValues) => {
      return apiRequest("PATCH", `/api/control-monitoring-rules/${editingRule?.id}`, {
        ...data,
        status: data.isActive ? "active" : "inactive",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/control-monitoring-rules"] });
      setIsDialogOpen(false);
      setEditingRule(null);
      form.reset();
      toast({ title: "Monitoring rule updated successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to update rule", description: error.message, variant: "destructive" });
    },
  });

  const handleOpenCreate = () => {
    setEditingRule(null);
    form.reset({
      name: "",
      description: "",
      controlType: "automated",
      dataSource: "",
      query: "",
      expectedResult: "",
      threshold: 95,
      checkFrequency: "daily",
      isActive: true,
      alertOnFailure: false,
      alertRecipients: "",
      remediationSteps: "",
    });
    setIsDialogOpen(true);
  };

  const handleOpenEdit = (rule: MonitoringRule) => {
    setEditingRule(rule);
    form.reset({
      name: rule.name,
      description: rule.description || "",
      controlType: rule.controlType,
      dataSource: rule.dataSource,
      query: rule.query || "",
      expectedResult: rule.expectedResult || "",
      threshold: rule.threshold ?? 95,
      checkFrequency: rule.checkFrequency,
      isActive: rule.isActive,
      alertOnFailure: rule.alertOnFailure,
      alertRecipients: rule.alertRecipients || "",
      remediationSteps: rule.remediationSteps || "",
    });
    setIsDialogOpen(true);
  };

  const handleSubmit = (data: RuleFormValues) => {
    if (editingRule) {
      updateMutation.mutate(data);
    } else {
      createMutation.mutate(data);
    }
  };

  const filteredRules = useMemo(() => {
    return rules.filter((r) => {
      const matchesSearch =
        !searchQuery ||
        r.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        r.dataSource?.toLowerCase().includes(searchQuery.toLowerCase());
      const matchesType = filterControlType === "all" || r.controlType === filterControlType;
      const matchesStatus = filterStatus === "all" || r.status === filterStatus;
      return matchesSearch && matchesType && matchesStatus;
    });
  }, [rules, searchQuery, filterControlType, filterStatus]);

  const filteredResults = useMemo(() => {
    return results.filter((r) => {
      const matchesSearch =
        !searchQuery || r.ruleName?.toLowerCase().includes(searchQuery.toLowerCase());
      return matchesSearch;
    });
  }, [results, searchQuery]);

  const stats = useMemo(() => {
    const total = rules.length;
    const active = rules.filter((r) => r.status === "active").length;
    const passRates = rules.filter((r) => r.passRate != null).map((r) => r.passRate!);
    const avgPassRate = passRates.length > 0 ? Math.round(passRates.reduce((a, b) => a + b, 0) / passRates.length) : 0;
    const now = new Date();
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    const failedChecks = results.filter(
      (r) => r.status === "fail" && new Date(r.executedAt) >= thirtyDaysAgo
    ).length;
    return { total, active, avgPassRate, failedChecks };
  }, [rules, results]);

  const trendData = useMemo(() => {
    if (results.length === 0) return [];
    const grouped: Record<string, { pass: number; fail: number }> = {};
    results.forEach((r) => {
      const date = new Date(r.executedAt).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
      if (!grouped[date]) grouped[date] = { pass: 0, fail: 0 };
      if (r.status === "pass") grouped[date].pass++;
      else if (r.status === "fail") grouped[date].fail++;
    });
    return Object.entries(grouped)
      .map(([date, counts]) => ({
        date,
        passRate:
          counts.pass + counts.fail > 0
            ? Math.round((counts.pass / (counts.pass + counts.fail)) * 100)
            : 0,
        pass: counts.pass,
        fail: counts.fail,
      }))
      .slice(-14);
  }, [results]);

  if (rulesLoading) {
    return (
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-10 w-36" />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
        <Skeleton className="h-96" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6" data-testid="control-monitoring-page">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-page-title">
            Continuous Control Monitoring
          </h1>
          <p className="text-muted-foreground">
            Automated monitoring rules and real-time compliance checks
          </p>
        </div>
        <Button onClick={handleOpenCreate} data-testid="button-create-rule">
          <Plus className="h-4 w-4 mr-2" /> New Rule
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card data-testid="card-total-rules">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-primary/10">
                <Monitor className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="text-total-rules">
                  {stats.total}
                </p>
                <p className="text-xs text-muted-foreground">Total Monitoring Rules</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-active-rules">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-chart-2/10">
                <Activity className="h-5 w-5 text-chart-2" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="text-active-rules">
                  {stats.active}
                </p>
                <p className="text-xs text-muted-foreground">Active Rules</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-pass-rate">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-chart-2/10">
                <CheckCircle className="h-5 w-5 text-chart-2" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="text-pass-rate">
                  {stats.avgPassRate}%
                </p>
                <p className="text-xs text-muted-foreground">Pass Rate</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card data-testid="card-failed-checks">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-destructive/10">
                <XCircle className="h-5 w-5 text-destructive" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="text-failed-checks">
                  {stats.failedChecks}
                </p>
                <p className="text-xs text-muted-foreground">Failed Checks (30d)</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex items-center gap-4 flex-wrap">
        <div className="relative flex-1 min-w-[200px] max-w-md">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search rules or results..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
            data-testid="input-search"
          />
        </div>
        <Select value={filterControlType} onValueChange={setFilterControlType}>
          <SelectTrigger className="w-44" data-testid="select-filter-control-type">
            <SelectValue placeholder="Control Type" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            <SelectItem value="automated">Automated</SelectItem>
            <SelectItem value="semi_automated">Semi-Automated</SelectItem>
            <SelectItem value="manual">Manual</SelectItem>
          </SelectContent>
        </Select>
        <Select value={filterStatus} onValueChange={setFilterStatus}>
          <SelectTrigger className="w-36" data-testid="select-filter-status">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="active">Active</SelectItem>
            <SelectItem value="inactive">Inactive</SelectItem>
            <SelectItem value="paused">Paused</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList data-testid="tabs-monitoring">
          <TabsTrigger value="rules" data-testid="tab-rules">
            Rules
          </TabsTrigger>
          <TabsTrigger value="results" data-testid="tab-results">
            Results
          </TabsTrigger>
          <TabsTrigger value="trends" data-testid="tab-trends">
            Trends
          </TabsTrigger>
        </TabsList>

        <TabsContent value="rules" className="mt-4">
          {filteredRules.length === 0 ? (
            <Card>
              <CardContent className="p-12 text-center">
                <Monitor className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                <h3 className="text-lg font-semibold mb-2">No Monitoring Rules</h3>
                <p className="text-muted-foreground mb-4">
                  {searchQuery || filterControlType !== "all" || filterStatus !== "all"
                    ? "No rules match your filters"
                    : "Create your first monitoring rule to begin continuous compliance checks"}
                </p>
                <Button onClick={handleOpenCreate} data-testid="button-create-first-rule">
                  <Plus className="h-4 w-4 mr-2" /> Create Rule
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <Table data-testid="table-rules">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Rule Name</TableHead>
                      <TableHead>Control Type</TableHead>
                      <TableHead>Data Source</TableHead>
                      <TableHead>Frequency</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Last Check</TableHead>
                      <TableHead>Pass Rate</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRules.map((rule) => (
                      <TableRow key={rule.id} data-testid={`row-rule-${rule.id}`}>
                        <TableCell className="font-medium" data-testid={`text-rule-name-${rule.id}`}>
                          {rule.name}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" data-testid={`badge-control-type-${rule.id}`}>
                            {controlTypeLabels[rule.controlType] || rule.controlType}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground" data-testid={`text-data-source-${rule.id}`}>
                          {rule.dataSource}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1.5 text-sm">
                            <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                            {frequencyLabels[rule.checkFrequency] || rule.checkFrequency}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={statusStyles[rule.status] || ""}
                            data-testid={`badge-status-${rule.id}`}
                          >
                            {rule.status === "active" && <Play className="h-3 w-3 mr-1" />}
                            {rule.status === "paused" && <Pause className="h-3 w-3 mr-1" />}
                            {rule.status.charAt(0).toUpperCase() + rule.status.slice(1)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm" data-testid={`text-last-check-${rule.id}`}>
                          {rule.lastCheckAt
                            ? new Date(rule.lastCheckAt).toLocaleString()
                            : "Never"}
                        </TableCell>
                        <TableCell data-testid={`text-pass-rate-${rule.id}`}>
                          {rule.passRate != null ? (
                            <span
                              className={
                                rule.passRate >= 90
                                  ? "text-chart-2 font-medium"
                                  : rule.passRate >= 70
                                  ? "text-chart-1 font-medium"
                                  : "text-destructive font-medium"
                              }
                            >
                              {rule.passRate}%
                            </span>
                          ) : (
                            <span className="text-muted-foreground">-</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleOpenEdit(rule)}
                            data-testid={`button-edit-rule-${rule.id}`}
                          >
                            Edit
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="results" className="mt-4">
          {resultsLoading ? (
            <Skeleton className="h-96" />
          ) : filteredResults.length === 0 ? (
            <Card>
              <CardContent className="p-12 text-center">
                <Zap className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                <h3 className="text-lg font-semibold mb-2">No Results Yet</h3>
                <p className="text-muted-foreground">
                  Monitoring results will appear here once rules execute their checks
                </p>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <div className="overflow-x-auto">
                <Table data-testid="table-results">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Rule Name</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Executed At</TableHead>
                      <TableHead>Actual Result</TableHead>
                      <TableHead>Deviation %</TableHead>
                      <TableHead>Details</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredResults.map((result) => (
                      <TableRow key={result.id} data-testid={`row-result-${result.id}`}>
                        <TableCell className="font-medium" data-testid={`text-result-rule-${result.id}`}>
                          {result.ruleName}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={resultStatusStyles[result.status] || ""}
                            data-testid={`badge-result-status-${result.id}`}
                          >
                            {result.status === "pass" && <CheckCircle className="h-3 w-3 mr-1" />}
                            {result.status === "fail" && <XCircle className="h-3 w-3 mr-1" />}
                            {result.status === "warning" && <AlertTriangle className="h-3 w-3 mr-1" />}
                            {result.status === "error" && <AlertTriangle className="h-3 w-3 mr-1" />}
                            {result.status.charAt(0).toUpperCase() + result.status.slice(1)}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm" data-testid={`text-executed-at-${result.id}`}>
                          {new Date(result.executedAt).toLocaleString()}
                        </TableCell>
                        <TableCell
                          className="max-w-[200px] truncate text-sm"
                          data-testid={`text-actual-result-${result.id}`}
                        >
                          {result.actualResult || "-"}
                        </TableCell>
                        <TableCell data-testid={`text-deviation-${result.id}`}>
                          {result.deviationPercentage != null ? (
                            <span
                              className={
                                result.deviationPercentage > 10
                                  ? "text-destructive font-medium"
                                  : result.deviationPercentage > 5
                                  ? "text-chart-1 font-medium"
                                  : "text-chart-2 font-medium"
                              }
                            >
                              {result.deviationPercentage}%
                            </span>
                          ) : (
                            "-"
                          )}
                        </TableCell>
                        <TableCell
                          className="max-w-[250px] truncate text-sm text-muted-foreground"
                          data-testid={`text-details-${result.id}`}
                        >
                          {result.details || "-"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="trends" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Activity className="h-5 w-5" />
                Pass/Fail Trend
              </CardTitle>
            </CardHeader>
            <CardContent>
              {trendData.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-16 text-center">
                  <Activity className="h-12 w-12 mb-4 text-muted-foreground" />
                  <h3 className="text-lg font-semibold mb-2">No Trend Data</h3>
                  <p className="text-muted-foreground">
                    Trend data will appear once monitoring results are collected
                  </p>
                </div>
              ) : (
                <div className="h-[350px]" data-testid="chart-trend">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={trendData}>
                      <CartesianGrid strokeDasharray="3 3" className="opacity-30" />
                      <XAxis dataKey="date" fontSize={12} />
                      <YAxis domain={[0, 100]} fontSize={12} tickFormatter={(v) => `${v}%`} />
                      <Tooltip
                        formatter={(value: number, name: string) => [
                          name === "passRate" ? `${value}%` : value,
                          name === "passRate" ? "Pass Rate" : name === "pass" ? "Passed" : "Failed",
                        ]}
                      />
                      <Line
                        type="monotone"
                        dataKey="passRate"
                        stroke="hsl(142, 71%, 45%)"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                        name="passRate"
                      />
                      <Line
                        type="monotone"
                        dataKey="fail"
                        stroke="hsl(0, 84%, 60%)"
                        strokeWidth={2}
                        dot={{ r: 3 }}
                        name="fail"
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle data-testid="text-dialog-title">
              {editingRule ? "Edit Monitoring Rule" : "Create Monitoring Rule"}
            </DialogTitle>
            <DialogDescription>
              {editingRule
                ? "Update the monitoring rule configuration"
                : "Define a new continuous monitoring rule for compliance checks"}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Rule Name</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g., Access Review Compliance Check"
                        {...field}
                        data-testid="input-rule-name"
                      />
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
                        placeholder="Describe the monitoring rule purpose..."
                        {...field}
                        data-testid="input-rule-description"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="controlType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Control Type</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-control-type">
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="automated">Automated</SelectItem>
                          <SelectItem value="semi_automated">Semi-Automated</SelectItem>
                          <SelectItem value="manual">Manual</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="checkFrequency"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Check Frequency</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-check-frequency">
                            <SelectValue placeholder="Select frequency" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value="real_time">Real-time</SelectItem>
                          <SelectItem value="hourly">Hourly</SelectItem>
                          <SelectItem value="daily">Daily</SelectItem>
                          <SelectItem value="weekly">Weekly</SelectItem>
                          <SelectItem value="monthly">Monthly</SelectItem>
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="dataSource"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Data Source</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="e.g., IAM System, SIEM, Cloud Config"
                        {...field}
                        data-testid="input-data-source"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="query"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Monitoring Query / Check</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Define the monitoring query or check logic..."
                        className="font-mono text-sm"
                        {...field}
                        data-testid="input-query"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="expectedResult"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Expected Result</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Describe the expected outcome..."
                        {...field}
                        data-testid="input-expected-result"
                      />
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
                      <Input
                        type="number"
                        min={0}
                        max={100}
                        {...field}
                        data-testid="input-threshold"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="isActive"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-lg border p-3">
                      <FormLabel className="mb-0">Active</FormLabel>
                      <FormControl>
                        <Switch
                          checked={field.value}
                          onCheckedChange={field.onChange}
                          data-testid="switch-is-active"
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="alertOnFailure"
                  render={({ field }) => (
                    <FormItem className="flex items-center justify-between rounded-lg border p-3">
                      <FormLabel className="mb-0">Alert on Failure</FormLabel>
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
              </div>

              <FormField
                control={form.control}
                name="alertRecipients"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Alert Recipients</FormLabel>
                    <FormControl>
                      <Input
                        placeholder="Comma-separated emails..."
                        {...field}
                        data-testid="input-alert-recipients"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="remediationSteps"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Remediation Steps</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Describe remediation steps if the check fails..."
                        {...field}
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
                  onClick={() => setIsDialogOpen(false)}
                  data-testid="button-cancel"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createMutation.isPending || updateMutation.isPending}
                  data-testid="button-submit-rule"
                >
                  {createMutation.isPending || updateMutation.isPending
                    ? "Saving..."
                    : editingRule
                    ? "Update Rule"
                    : "Create Rule"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
