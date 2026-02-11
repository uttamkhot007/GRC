import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useTenant } from "@/contexts/tenant-context";
import { useToast } from "@/hooks/use-toast";
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  Minus,
  Target,
  Plus,
  Search,
  Award,
  ArrowUp,
  ArrowDown,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
} from "recharts";
import type { ComplianceBenchmark } from "@shared/schema";

const benchmarkFormSchema = z.object({
  frameworkName: z.string().min(1, "Framework name is required"),
  category: z.enum(["security", "privacy", "governance", "industry", "regional"]),
  tenantScore: z.number().min(0).max(100),
  industryAverage: z.number().min(0).max(100),
  topQuartile: z.number().min(0).max(100),
  peerCount: z.number().min(0).optional(),
  region: z.string().optional(),
  industry: z.string().optional(),
  dataSource: z.string().optional(),
  notes: z.string().optional(),
});

type BenchmarkFormValues = z.infer<typeof benchmarkFormSchema>;

const CATEGORIES = [
  { value: "security", label: "Security" },
  { value: "privacy", label: "Privacy" },
  { value: "governance", label: "Governance" },
  { value: "industry", label: "Industry" },
  { value: "regional", label: "Regional" },
];

function TrendIndicator({ score, average }: { score: number; average: number }) {
  const diff = score - average;
  if (diff > 2) {
    return (
      <span className="inline-flex items-center gap-1 text-green-600 dark:text-green-400" data-testid="trend-up">
        <ArrowUp className="h-4 w-4" />
        <span className="text-xs font-medium">Up</span>
      </span>
    );
  }
  if (diff < -2) {
    return (
      <span className="inline-flex items-center gap-1 text-red-600 dark:text-red-400" data-testid="trend-down">
        <ArrowDown className="h-4 w-4" />
        <span className="text-xs font-medium">Down</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-yellow-600 dark:text-yellow-400" data-testid="trend-stable">
      <Minus className="h-4 w-4" />
      <span className="text-xs font-medium">Stable</span>
    </span>
  );
}

function getPercentileRank(score: number, average: number, topQuartile: number): number {
  if (score >= topQuartile) return Math.min(95, 75 + ((score - topQuartile) / (100 - topQuartile)) * 20);
  if (score >= average) return 50 + ((score - average) / (topQuartile - average)) * 25;
  return Math.max(5, (score / average) * 50);
}

export default function ComplianceBenchmarkingPage() {
  const { currentTenantId } = useTenant();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [dialogOpen, setDialogOpen] = useState(false);

  const { data: benchmarks = [], isLoading } = useQuery<ComplianceBenchmark[]>({
    queryKey: ["/api/compliance-benchmarks"],
  });

  const createMutation = useMutation({
    mutationFn: async (values: BenchmarkFormValues) => {
      const payload = {
        tenantId: currentTenantId,
        frameworkName: values.frameworkName,
        tenantScore: values.tenantScore,
        industryAverage: values.industryAverage,
        topQuartile: values.topQuartile,
        peerCount: values.peerCount || 0,
        region: values.region || "",
        industry: values.industry || "",
      };
      const res = await apiRequest("POST", "/api/compliance-benchmarks", payload);
      return res.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/compliance-benchmarks"] });
      setDialogOpen(false);
      toast({ title: "Benchmark created", description: "Compliance benchmark has been added." });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const form = useForm<BenchmarkFormValues>({
    resolver: zodResolver(benchmarkFormSchema),
    defaultValues: {
      frameworkName: "",
      category: "security",
      tenantScore: 0,
      industryAverage: 0,
      topQuartile: 0,
      peerCount: 0,
      region: "",
      industry: "",
      dataSource: "",
      notes: "",
    },
  });

  const filteredBenchmarks = useMemo(() => {
    return benchmarks.filter((b) => {
      const matchesSearch = !searchQuery ||
        (b.frameworkName?.toLowerCase().includes(searchQuery.toLowerCase()));
      const matchesCategory = categoryFilter === "all" || true;
      return matchesSearch && matchesCategory;
    });
  }, [benchmarks, searchQuery, categoryFilter]);

  const overallScore = useMemo(() => {
    if (filteredBenchmarks.length === 0) return 0;
    const sum = filteredBenchmarks.reduce((acc, b) => acc + (b.tenantScore || 0), 0);
    return Math.round(sum / filteredBenchmarks.length);
  }, [filteredBenchmarks]);

  const avgIndustry = useMemo(() => {
    if (filteredBenchmarks.length === 0) return 0;
    const sum = filteredBenchmarks.reduce((acc, b) => acc + (b.industryAverage || 0), 0);
    return Math.round(sum / filteredBenchmarks.length);
  }, [filteredBenchmarks]);

  const avgPercentile = useMemo(() => {
    if (filteredBenchmarks.length === 0) return 0;
    const sum = filteredBenchmarks.reduce((acc, b) => {
      return acc + getPercentileRank(b.tenantScore || 0, b.industryAverage || 0, b.topQuartile || 0);
    }, 0);
    return Math.round(sum / filteredBenchmarks.length);
  }, [filteredBenchmarks]);

  const radarData = useMemo(() => {
    return filteredBenchmarks.map((b) => ({
      framework: b.frameworkName || "Unknown",
      yourScore: b.tenantScore || 0,
      industryAverage: b.industryAverage || 0,
      topQuartile: b.topQuartile || 0,
    }));
  }, [filteredBenchmarks]);

  const gapData = useMemo(() => {
    return filteredBenchmarks.map((b) => ({
      framework: b.frameworkName || "Unknown",
      gap: (b.tenantScore || 0) - (b.industryAverage || 0),
      tenantScore: b.tenantScore || 0,
      industryAverage: b.industryAverage || 0,
    }));
  }, [filteredBenchmarks]);

  function onSubmit(values: BenchmarkFormValues) {
    createMutation.mutate(values);
  }

  if (isLoading) {
    return (
      <div className="p-6 space-y-6" data-testid="loading-skeleton">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
                <Skeleton className="h-4 w-24" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-16" />
              </CardContent>
            </Card>
          ))}
        </div>
        <Skeleton className="h-[400px] w-full" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6" data-testid="compliance-benchmarking-page">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold" data-testid="text-page-title">
            Compliance Score Benchmarking
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Compare your compliance posture against industry peers and top performers
          </p>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogTrigger asChild>
            <Button data-testid="button-add-benchmark">
              <Plus className="h-4 w-4 mr-2" />
              Add Benchmark
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Add Compliance Benchmark</DialogTitle>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                <FormField
                  control={form.control}
                  name="frameworkName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Framework Name</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g. ISO 27001" {...field} data-testid="input-framework-name" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="category"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Category</FormLabel>
                      <Select onValueChange={field.onChange} defaultValue={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-category">
                            <SelectValue placeholder="Select category" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {CATEGORIES.map((c) => (
                            <SelectItem key={c.value} value={c.value}>
                              {c.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="grid grid-cols-3 gap-3">
                  <FormField
                    control={form.control}
                    name="tenantScore"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Your Score</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            {...field}
                            onChange={(e) => field.onChange(Number(e.target.value))}
                            data-testid="input-your-score"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="industryAverage"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Industry Avg</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            {...field}
                            onChange={(e) => field.onChange(Number(e.target.value))}
                            data-testid="input-industry-average"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="topQuartile"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Top Quartile</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            {...field}
                            onChange={(e) => field.onChange(Number(e.target.value))}
                            data-testid="input-top-quartile"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                <FormField
                  control={form.control}
                  name="peerCount"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Peer Group Size</FormLabel>
                      <FormControl>
                        <Input
                          type="number"
                          min={0}
                          {...field}
                          onChange={(e) => field.onChange(Number(e.target.value))}
                          data-testid="input-peer-group-size"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    control={form.control}
                    name="region"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Region</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. North America" {...field} data-testid="input-region" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="industry"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Industry</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g. Financial Services" {...field} data-testid="input-industry" />
                        </FormControl>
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
                        <Input placeholder="e.g. Internal Audit Q4 2025" {...field} data-testid="input-data-source" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="notes"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Notes</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Additional notes..." {...field} data-testid="textarea-notes" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button type="submit" className="w-full" disabled={createMutation.isPending} data-testid="button-submit-benchmark">
                  {createMutation.isPending ? "Creating..." : "Create Benchmark"}
                </Button>
              </form>
            </Form>
          </DialogContent>
        </Dialog>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card data-testid="card-overall-score">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Overall Compliance Score</CardTitle>
            <Target className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-overall-score">{overallScore}%</div>
            <p className="text-xs text-muted-foreground mt-1">Across all benchmarked frameworks</p>
          </CardContent>
        </Card>
        <Card data-testid="card-industry-average">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Industry Average</CardTitle>
            <BarChart3 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-industry-average">{avgIndustry}%</div>
            <p className="text-xs text-muted-foreground mt-1">Peer group benchmark</p>
          </CardContent>
        </Card>
        <Card data-testid="card-percentile-rank">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Percentile Rank</CardTitle>
            <Award className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-percentile-rank">{avgPercentile}th</div>
            <p className="text-xs text-muted-foreground mt-1">Among industry peers</p>
          </CardContent>
        </Card>
        <Card data-testid="card-frameworks-benchmarked">
          <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Frameworks Benchmarked</CardTitle>
            <TrendingUp className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="text-frameworks-count">{filteredBenchmarks.length}</div>
            <p className="text-xs text-muted-foreground mt-1">Active benchmark comparisons</p>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search frameworks..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
            data-testid="input-search"
          />
        </div>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-[180px]" data-testid="select-filter-category">
            <SelectValue placeholder="Filter by category" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Categories</SelectItem>
            {CATEGORIES.map((c) => (
              <SelectItem key={c.value} value={c.value}>
                {c.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {filteredBenchmarks.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <Card data-testid="card-radar-chart">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Framework Comparison - Radar</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={350}>
                <RadarChart data={radarData}>
                  <PolarGrid />
                  <PolarAngleAxis dataKey="framework" tick={{ fontSize: 11 }} />
                  <PolarRadiusAxis angle={30} domain={[0, 100]} tick={{ fontSize: 10 }} />
                  <Radar
                    name="Your Score"
                    dataKey="yourScore"
                    stroke="hsl(217, 91%, 60%)"
                    fill="hsl(217, 91%, 60%)"
                    fillOpacity={0.3}
                  />
                  <Radar
                    name="Industry Average"
                    dataKey="industryAverage"
                    stroke="hsl(38, 92%, 50%)"
                    fill="hsl(38, 92%, 50%)"
                    fillOpacity={0.15}
                  />
                  <Radar
                    name="Top Quartile"
                    dataKey="topQuartile"
                    stroke="hsl(142, 71%, 45%)"
                    fill="hsl(142, 71%, 45%)"
                    fillOpacity={0.1}
                  />
                  <Legend />
                  <Tooltip />
                </RadarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card data-testid="card-bar-chart">
            <CardHeader className="pb-2">
              <CardTitle className="text-base">Framework Comparison - Grouped Bar</CardTitle>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={350}>
                <BarChart data={radarData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="framework" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="yourScore" name="Your Score" fill="hsl(217, 91%, 60%)" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="industryAverage" name="Industry Average" fill="hsl(38, 92%, 50%)" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="topQuartile" name="Top Quartile" fill="hsl(142, 71%, 45%)" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </div>
      )}

      {filteredBenchmarks.length > 0 && (
        <Card data-testid="card-gap-analysis">
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Gap Analysis</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {gapData.map((item, index) => {
              const isPositive = item.gap >= 0;
              return (
                <div key={index} className="space-y-1" data-testid={`gap-item-${index}`}>
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium min-w-[120px]">{item.framework}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-muted-foreground text-xs">
                        {item.tenantScore}% vs {item.industryAverage}% avg
                      </span>
                      <Badge
                        variant={isPositive ? "default" : "destructive"}
                        className="text-xs"
                      >
                        {isPositive ? "+" : ""}{item.gap.toFixed(1)}%
                      </Badge>
                    </div>
                  </div>
                  <div className="relative h-3 rounded-full bg-muted overflow-hidden">
                    <div
                      className={`absolute top-0 h-full rounded-full transition-all ${
                        isPositive
                          ? "bg-green-500 dark:bg-green-400 left-1/2"
                          : "bg-red-500 dark:bg-red-400 right-1/2"
                      }`}
                      style={{
                        width: `${Math.min(Math.abs(item.gap) / 2, 50)}%`,
                      }}
                    />
                    <div className="absolute top-0 left-1/2 h-full w-px bg-foreground/30" />
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      <Card data-testid="card-benchmark-table">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Benchmark Details</CardTitle>
        </CardHeader>
        <CardContent>
          {filteredBenchmarks.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-12 text-center" data-testid="empty-state">
              <BarChart3 className="h-12 w-12 text-muted-foreground mb-4" />
              <h3 className="text-lg font-medium">No benchmarks yet</h3>
              <p className="text-sm text-muted-foreground mt-1 max-w-md">
                Add your first compliance benchmark to start comparing your scores against industry peers.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Framework</TableHead>
                    <TableHead className="text-right">Your Score (%)</TableHead>
                    <TableHead className="text-right">Industry Avg (%)</TableHead>
                    <TableHead className="text-right">Top Quartile (%)</TableHead>
                    <TableHead className="text-right">Percentile</TableHead>
                    <TableHead className="text-center">Trend</TableHead>
                    <TableHead className="text-right">Gap</TableHead>
                    <TableHead>Last Updated</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredBenchmarks.map((b, index) => {
                    const gap = (b.tenantScore || 0) - (b.industryAverage || 0);
                    const percentile = getPercentileRank(
                      b.tenantScore || 0,
                      b.industryAverage || 0,
                      b.topQuartile || 0
                    );
                    return (
                      <TableRow key={b.id} data-testid={`row-benchmark-${index}`}>
                        <TableCell className="font-medium" data-testid={`text-framework-${index}`}>
                          {b.frameworkName}
                        </TableCell>
                        <TableCell className="text-right" data-testid={`text-your-score-${index}`}>
                          {b.tenantScore?.toFixed(1)}
                        </TableCell>
                        <TableCell className="text-right" data-testid={`text-industry-avg-${index}`}>
                          {b.industryAverage?.toFixed(1)}
                        </TableCell>
                        <TableCell className="text-right" data-testid={`text-top-quartile-${index}`}>
                          {b.topQuartile?.toFixed(1)}
                        </TableCell>
                        <TableCell className="text-right" data-testid={`text-percentile-${index}`}>
                          {Math.round(percentile)}th
                        </TableCell>
                        <TableCell className="text-center">
                          <TrendIndicator score={b.tenantScore || 0} average={b.industryAverage || 0} />
                        </TableCell>
                        <TableCell className="text-right">
                          <span
                            className={gap >= 0 ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"}
                            data-testid={`text-gap-${index}`}
                          >
                            {gap >= 0 ? "+" : ""}{gap.toFixed(1)}%
                          </span>
                        </TableCell>
                        <TableCell className="text-muted-foreground text-sm" data-testid={`text-updated-${index}`}>
                          {b.createdAt ? new Date(b.createdAt).toLocaleDateString() : "N/A"}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
