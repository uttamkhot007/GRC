import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  DollarSign,
  TrendingUp,
  Shield,
  Plus,
  Search,
  BarChart3,
  AlertTriangle,
  Calculator,
  Activity,
  Edit,
  Trash2,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormControl,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Skeleton } from "@/components/ui/skeleton";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useTenant } from "@/contexts/tenant-context";
import type { CyberRiskQuantification } from "@shared/schema";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

function formatCurrency(value: number | null | undefined): string {
  if (value == null) return "$0";
  return "$" + value.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 0 });
}

const quantFormSchema = z.object({
  name: z.string().min(1, "Name is required"),
  description: z.string().optional(),
  methodology: z.string().default("fair"),
  status: z.string().default("draft"),
  tefMin: z.coerce.number().min(0, "Must be >= 0"),
  tefMax: z.coerce.number().min(0, "Must be >= 0"),
  tefLikely: z.coerce.number().min(0, "Must be >= 0"),
  vulnFraction: z.coerce.number().min(0).max(1, "Must be 0-1"),
  plmMin: z.coerce.number().min(0, "Must be >= 0"),
  plmMax: z.coerce.number().min(0, "Must be >= 0"),
  plmLikely: z.coerce.number().min(0, "Must be >= 0"),
  slmMin: z.coerce.number().min(0).optional().default(0),
  slmMax: z.coerce.number().min(0).optional().default(0),
  slmLikely: z.coerce.number().min(0).optional().default(0),
  confidenceLevel: z.coerce.number().min(0).max(1, "Must be 0-1").default(0.8),
});

type QuantFormValues = z.infer<typeof quantFormSchema>;

function calcPert(min: number, likely: number, max: number): number {
  return (min + 4 * likely + max) / 6;
}

function computeMetrics(values: QuantFormValues) {
  const tef = calcPert(values.tefMin, values.tefLikely, values.tefMax);
  const aro = tef * values.vulnFraction;
  const primaryLoss = calcPert(values.plmMin, values.plmLikely, values.plmMax);
  const secondaryLoss = calcPert(values.slmMin || 0, values.slmLikely || 0, values.slmMax || 0);
  const sle = primaryLoss + secondaryLoss;
  const ale = sle * aro;
  return { sle, aro, ale };
}

const statusConfig: Record<string, { label: string; variant: "default" | "secondary" | "outline" }> = {
  draft: { label: "Draft", variant: "secondary" },
  in_progress: { label: "In Progress", variant: "outline" },
  completed: { label: "Completed", variant: "default" },
};

export default function CyberRiskQuantificationPage() {
  const { toast } = useToast();
  const { currentTenant } = useTenant();
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<CyberRiskQuantification | null>(null);

  const { data: analyses = [], isLoading } = useQuery<CyberRiskQuantification[]>({
    queryKey: ["/api/cyber-risk-quantifications"],
  });

  const form = useForm<QuantFormValues>({
    resolver: zodResolver(quantFormSchema),
    defaultValues: {
      name: "",
      description: "",
      methodology: "fair",
      status: "draft",
      tefMin: 0,
      tefMax: 0,
      tefLikely: 0,
      vulnFraction: 0.5,
      plmMin: 0,
      plmMax: 0,
      plmLikely: 0,
      slmMin: 0,
      slmMax: 0,
      slmLikely: 0,
      confidenceLevel: 0.8,
    },
  });

  const watchedValues = form.watch();
  const liveMetrics = useMemo(() => {
    try {
      return computeMetrics(watchedValues);
    } catch {
      return { sle: 0, aro: 0, ale: 0 };
    }
  }, [watchedValues]);

  const createMutation = useMutation({
    mutationFn: async (data: QuantFormValues) => {
      const metrics = computeMetrics(data);
      const payload = {
        tenantId: currentTenant?.id,
        name: data.name,
        description: data.description || "",
        methodology: data.methodology,
        status: data.status,
        threatEventFrequency: { min: data.tefMin, max: data.tefMax, likely: data.tefLikely },
        vulnerabilityFraction: { value: data.vulnFraction },
        primaryLoss: { min: data.plmMin, max: data.plmMax, likely: data.plmLikely },
        secondaryLoss: { min: data.slmMin, max: data.slmMax, likely: data.slmLikely },
        lossMagnitude: { primary: data.plmLikely, secondary: data.slmLikely },
        singleLossExpectancy: metrics.sle,
        annualRateOfOccurrence: metrics.aro,
        annualizedLossExpectancy: metrics.ale,
        confidenceLevel: data.confidenceLevel,
      };
      return await apiRequest("POST", "/api/cyber-risk-quantifications", payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/cyber-risk-quantifications"] });
      toast({ title: "Analysis created successfully" });
      closeDialog();
    },
    onError: (error: any) => {
      toast({ title: "Failed to create analysis", description: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async (data: QuantFormValues) => {
      if (!editingItem) return;
      const metrics = computeMetrics(data);
      const payload = {
        name: data.name,
        description: data.description || "",
        methodology: data.methodology,
        status: data.status,
        threatEventFrequency: { min: data.tefMin, max: data.tefMax, likely: data.tefLikely },
        vulnerabilityFraction: { value: data.vulnFraction },
        primaryLoss: { min: data.plmMin, max: data.plmMax, likely: data.plmLikely },
        secondaryLoss: { min: data.slmMin, max: data.slmMax, likely: data.slmLikely },
        lossMagnitude: { primary: data.plmLikely, secondary: data.slmLikely },
        singleLossExpectancy: metrics.sle,
        annualRateOfOccurrence: metrics.aro,
        annualizedLossExpectancy: metrics.ale,
        confidenceLevel: data.confidenceLevel,
      };
      return await apiRequest("PATCH", `/api/cyber-risk-quantifications/${editingItem.id}`, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/cyber-risk-quantifications"] });
      toast({ title: "Analysis updated successfully" });
      closeDialog();
    },
    onError: (error: any) => {
      toast({ title: "Failed to update analysis", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest("DELETE", `/api/cyber-risk-quantifications/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/cyber-risk-quantifications"] });
      toast({ title: "Analysis deleted successfully" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to delete analysis", description: error.message, variant: "destructive" });
    },
  });

  function closeDialog() {
    setIsDialogOpen(false);
    setEditingItem(null);
    form.reset();
  }

  function openCreate() {
    setEditingItem(null);
    form.reset({
      name: "",
      description: "",
      methodology: "fair",
      status: "draft",
      tefMin: 0,
      tefMax: 0,
      tefLikely: 0,
      vulnFraction: 0.5,
      plmMin: 0,
      plmMax: 0,
      plmLikely: 0,
      slmMin: 0,
      slmMax: 0,
      slmLikely: 0,
      confidenceLevel: 0.8,
    });
    setIsDialogOpen(true);
  }

  function openEdit(item: CyberRiskQuantification) {
    setEditingItem(item);
    const tef = item.threatEventFrequency as any || {};
    const pl = item.primaryLoss as any || {};
    const sl = item.secondaryLoss as any || {};
    const vf = item.vulnerabilityFraction as any || {};
    form.reset({
      name: item.name,
      description: item.description || "",
      methodology: item.methodology || "fair",
      status: item.status || "draft",
      tefMin: tef.min || 0,
      tefMax: tef.max || 0,
      tefLikely: tef.likely || 0,
      vulnFraction: vf.value ?? 0.5,
      plmMin: pl.min || 0,
      plmMax: pl.max || 0,
      plmLikely: pl.likely || 0,
      slmMin: sl.min || 0,
      slmMax: sl.max || 0,
      slmLikely: sl.likely || 0,
      confidenceLevel: item.confidenceLevel ?? 0.8,
    });
    setIsDialogOpen(true);
  }

  function onSubmit(data: QuantFormValues) {
    if (editingItem) {
      updateMutation.mutate(data);
    } else {
      createMutation.mutate(data);
    }
  }

  const filteredAnalyses = useMemo(() => {
    return analyses.filter((a) => {
      const matchSearch =
        !searchQuery ||
        a.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        a.description?.toLowerCase().includes(searchQuery.toLowerCase());
      const matchStatus = statusFilter === "all" || a.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [analyses, searchQuery, statusFilter]);

  const summaryStats = useMemo(() => {
    const totalAle = analyses.reduce((sum, a) => sum + (a.annualizedLossExpectancy || 0), 0);
    const avgConfidence =
      analyses.length > 0
        ? analyses.reduce((sum, a) => sum + (a.confidenceLevel || 0), 0) / analyses.length
        : 0;
    const activeCount = analyses.filter((a) => a.status === "in_progress").length;
    return {
      total: analyses.length,
      totalAle,
      avgConfidence,
      active: activeCount,
    };
  }, [analyses]);

  const chartData = useMemo(() => {
    return [...filteredAnalyses]
      .filter((a) => (a.annualizedLossExpectancy || 0) > 0)
      .sort((a, b) => (b.annualizedLossExpectancy || 0) - (a.annualizedLossExpectancy || 0))
      .slice(0, 10)
      .map((a) => ({
        name: a.name.length > 20 ? a.name.slice(0, 20) + "..." : a.name,
        ale: Math.round(a.annualizedLossExpectancy || 0),
      }));
  }, [filteredAnalyses]);

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-8 w-64" />
          <Skeleton className="h-9 w-40" />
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
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-page-title">
            Cyber Risk Quantification
          </h1>
          <p className="text-muted-foreground">
            FAIR methodology-based risk quantification and financial impact analysis
          </p>
        </div>
        <Button onClick={openCreate} data-testid="button-create-analysis">
          <Plus className="h-4 w-4 mr-2" /> New Analysis
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card data-testid="card-total-analyses">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Analyses</CardTitle>
            <Calculator className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-total-analyses">
              {summaryStats.total}
            </div>
          </CardContent>
        </Card>
        <Card data-testid="card-total-ale">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Annual Loss Expectancy
            </CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-total-ale">
              {formatCurrency(summaryStats.totalAle)}
            </div>
          </CardContent>
        </Card>
        <Card data-testid="card-avg-confidence">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Avg Confidence Level
            </CardTitle>
            <Shield className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-avg-confidence">
              {(summaryStats.avgConfidence * 100).toFixed(0)}%
            </div>
          </CardContent>
        </Card>
        <Card data-testid="card-active-analyses">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active Analyses</CardTitle>
            <Activity className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-active-analyses">
              {summaryStats.active}
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="table" className="space-y-4">
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <TabsList>
            <TabsTrigger value="table" data-testid="tab-table">
              <AlertTriangle className="h-4 w-4 mr-1.5" /> Analysis Table
            </TabsTrigger>
            <TabsTrigger value="chart" data-testid="tab-chart">
              <BarChart3 className="h-4 w-4 mr-1.5" /> Risk Chart
            </TabsTrigger>
          </TabsList>
          <div className="flex items-center gap-3 flex-wrap">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search analyses..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 w-64"
                data-testid="input-search"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-40" data-testid="select-status-filter">
                <SelectValue placeholder="All Statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="draft">Draft</SelectItem>
                <SelectItem value="in_progress">In Progress</SelectItem>
                <SelectItem value="completed">Completed</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <TabsContent value="table">
          {filteredAnalyses.length === 0 ? (
            <Card>
              <CardContent className="p-12 text-center">
                <Calculator className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
                <h3 className="text-lg font-semibold mb-2">No Analyses Found</h3>
                <p className="text-muted-foreground mb-4">
                  {searchQuery || statusFilter !== "all"
                    ? "No analyses match your search criteria"
                    : "Create your first cyber risk quantification analysis to get started"}
                </p>
                <Button onClick={openCreate} data-testid="button-create-first">
                  <Plus className="h-4 w-4 mr-2" /> Create Analysis
                </Button>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full" data-testid="table-analyses">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left p-4 text-sm font-medium text-muted-foreground">Name</th>
                        <th className="text-left p-4 text-sm font-medium text-muted-foreground">Status</th>
                        <th className="text-right p-4 text-sm font-medium text-muted-foreground">ALE</th>
                        <th className="text-right p-4 text-sm font-medium text-muted-foreground">SLE</th>
                        <th className="text-right p-4 text-sm font-medium text-muted-foreground">ARO</th>
                        <th className="text-right p-4 text-sm font-medium text-muted-foreground">Confidence</th>
                        <th className="text-left p-4 text-sm font-medium text-muted-foreground">Created</th>
                        <th className="text-right p-4 text-sm font-medium text-muted-foreground">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAnalyses.map((analysis) => {
                        const sc = statusConfig[analysis.status || "draft"] || statusConfig.draft;
                        return (
                          <tr
                            key={analysis.id}
                            className="border-b border-border last:border-0"
                            data-testid={`row-analysis-${analysis.id}`}
                          >
                            <td className="p-4">
                              <div>
                                <p className="font-medium" data-testid={`text-name-${analysis.id}`}>
                                  {analysis.name}
                                </p>
                                {analysis.description && (
                                  <p className="text-xs text-muted-foreground line-clamp-1">
                                    {analysis.description}
                                  </p>
                                )}
                              </div>
                            </td>
                            <td className="p-4">
                              <Badge variant={sc.variant} data-testid={`badge-status-${analysis.id}`}>
                                {sc.label}
                              </Badge>
                            </td>
                            <td className="p-4 text-right font-medium" data-testid={`text-ale-${analysis.id}`}>
                              {formatCurrency(analysis.annualizedLossExpectancy)}
                            </td>
                            <td className="p-4 text-right" data-testid={`text-sle-${analysis.id}`}>
                              {formatCurrency(analysis.singleLossExpectancy)}
                            </td>
                            <td className="p-4 text-right" data-testid={`text-aro-${analysis.id}`}>
                              {(analysis.annualRateOfOccurrence || 0).toFixed(2)}
                            </td>
                            <td className="p-4 text-right" data-testid={`text-confidence-${analysis.id}`}>
                              {((analysis.confidenceLevel || 0) * 100).toFixed(0)}%
                            </td>
                            <td className="p-4 text-sm text-muted-foreground">
                              {analysis.createdAt
                                ? new Date(analysis.createdAt).toLocaleDateString()
                                : "-"}
                            </td>
                            <td className="p-4 text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => openEdit(analysis)}
                                  data-testid={`button-edit-${analysis.id}`}
                                >
                                  <Edit className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  onClick={() => deleteMutation.mutate(analysis.id)}
                                  data-testid={`button-delete-${analysis.id}`}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="chart">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <TrendingUp className="h-5 w-5" /> Top Risks by Annualized Loss Expectancy
              </CardTitle>
            </CardHeader>
            <CardContent>
              {chartData.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                  <BarChart3 className="h-12 w-12 mb-4" />
                  <p>No data available for chart visualization</p>
                </div>
              ) : (
                <ResponsiveContainer width="100%" height={400}>
                  <BarChart data={chartData} layout="vertical" margin={{ left: 20, right: 20 }}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis
                      type="number"
                      tickFormatter={(v) => formatCurrency(v)}
                      className="text-xs"
                    />
                    <YAxis
                      dataKey="name"
                      type="category"
                      width={160}
                      className="text-xs"
                    />
                    <Tooltip
                      formatter={(value: number) => [formatCurrency(value), "ALE"]}
                      contentStyle={{
                        backgroundColor: "hsl(var(--card))",
                        border: "1px solid hsl(var(--border))",
                        borderRadius: "var(--radius)",
                        color: "hsl(var(--foreground))",
                      }}
                    />
                    <Bar
                      dataKey="ale"
                      fill="hsl(var(--primary))"
                      radius={[0, 4, 4, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={isDialogOpen} onOpenChange={(open) => { if (!open) closeDialog(); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle data-testid="text-dialog-title">
              {editingItem ? "Edit Analysis" : "New Risk Quantification Analysis"}
            </DialogTitle>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Analysis Name</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., Ransomware Financial Impact" {...field} data-testid="input-name" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="methodology"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Methodology</FormLabel>
                        <Select onValueChange={field.onChange} value={field.value}>
                          <FormControl>
                            <SelectTrigger data-testid="select-methodology">
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="fair">FAIR</SelectItem>
                            <SelectItem value="monte_carlo">Monte Carlo</SelectItem>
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
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="draft">Draft</SelectItem>
                            <SelectItem value="in_progress">In Progress</SelectItem>
                            <SelectItem value="completed">Completed</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              <FormField
                control={form.control}
                name="description"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Description</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder="Describe the risk analysis scenario..."
                        {...field}
                        data-testid="input-description"
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="space-y-3">
                <h4 className="text-sm font-semibold flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4" /> Threat Event Frequency (TEF)
                </h4>
                <div className="grid grid-cols-3 gap-4">
                  <FormField
                    control={form.control}
                    name="tefMin"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Minimum</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.1" {...field} data-testid="input-tef-min" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="tefLikely"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Most Likely</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.1" {...field} data-testid="input-tef-likely" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="tefMax"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Maximum</FormLabel>
                        <FormControl>
                          <Input type="number" step="0.1" {...field} data-testid="input-tef-max" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              <FormField
                control={form.control}
                name="vulnFraction"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Vulnerability Fraction (0-1)</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.01" min="0" max="1" {...field} data-testid="input-vuln-fraction" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="space-y-3">
                <h4 className="text-sm font-semibold flex items-center gap-2">
                  <DollarSign className="h-4 w-4" /> Primary Loss Magnitude
                </h4>
                <div className="grid grid-cols-3 gap-4">
                  <FormField
                    control={form.control}
                    name="plmMin"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Minimum ($)</FormLabel>
                        <FormControl>
                          <Input type="number" step="1000" {...field} data-testid="input-plm-min" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="plmLikely"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Most Likely ($)</FormLabel>
                        <FormControl>
                          <Input type="number" step="1000" {...field} data-testid="input-plm-likely" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="plmMax"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Maximum ($)</FormLabel>
                        <FormControl>
                          <Input type="number" step="1000" {...field} data-testid="input-plm-max" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              <div className="space-y-3">
                <h4 className="text-sm font-semibold flex items-center gap-2">
                  <DollarSign className="h-4 w-4" /> Secondary Loss Magnitude
                </h4>
                <div className="grid grid-cols-3 gap-4">
                  <FormField
                    control={form.control}
                    name="slmMin"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Minimum ($)</FormLabel>
                        <FormControl>
                          <Input type="number" step="1000" {...field} data-testid="input-slm-min" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="slmLikely"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Most Likely ($)</FormLabel>
                        <FormControl>
                          <Input type="number" step="1000" {...field} data-testid="input-slm-likely" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="slmMax"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Maximum ($)</FormLabel>
                        <FormControl>
                          <Input type="number" step="1000" {...field} data-testid="input-slm-max" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>

              <FormField
                control={form.control}
                name="confidenceLevel"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Confidence Level (0-1)</FormLabel>
                    <FormControl>
                      <Input type="number" step="0.05" min="0" max="1" {...field} data-testid="input-confidence" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <Card className="bg-muted/50">
                <CardContent className="p-4">
                  <h4 className="text-sm font-semibold mb-3 flex items-center gap-2">
                    <Calculator className="h-4 w-4" /> Calculated Metrics (Live)
                  </h4>
                  <div className="grid grid-cols-3 gap-4">
                    <div>
                      <p className="text-xs text-muted-foreground">Single Loss Expectancy (SLE)</p>
                      <p className="text-lg font-bold" data-testid="text-calc-sle">
                        {formatCurrency(liveMetrics.sle)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Annual Rate of Occurrence (ARO)</p>
                      <p className="text-lg font-bold" data-testid="text-calc-aro">
                        {liveMetrics.aro.toFixed(2)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground">Annualized Loss Expectancy (ALE)</p>
                      <p className="text-lg font-bold text-destructive" data-testid="text-calc-ale">
                        {formatCurrency(liveMetrics.ale)}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={closeDialog} data-testid="button-cancel">
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={createMutation.isPending || updateMutation.isPending}
                  data-testid="button-submit"
                >
                  {createMutation.isPending || updateMutation.isPending
                    ? "Saving..."
                    : editingItem
                      ? "Update Analysis"
                      : "Create Analysis"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
