import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Shield,
  CheckCircle,
  AlertTriangle,
  XCircle,
  Plus,
  Search,
  FileText,
  Scale,
  Clock,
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
import { Switch } from "@/components/ui/switch";
import { Skeleton } from "@/components/ui/skeleton";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useTenant } from "@/contexts/tenant-context";
import {
  PieChart,
  Pie,
  Cell,
  Tooltip as RechartsTooltip,
  ResponsiveContainer,
} from "recharts";

interface SoxControl {
  id: string;
  tenantId: string | null;
  controlId: string;
  name: string;
  description: string | null;
  category: string | null;
  processArea: string | null;
  controlType: string | null;
  frequency: string | null;
  owner: string | null;
  status: string | null;
  lastTestDate: string | null;
  nextTestDate: string | null;
  testResults: any;
  deficiencies: any;
  materialWeakness: boolean | null;
  significantDeficiency: boolean | null;
  evidence: any;
  createdAt: string | null;
  updatedAt: string | null;
}

const controlTypeOptions = [
  { value: "preventive", label: "Preventive" },
  { value: "detective", label: "Detective" },
  { value: "corrective", label: "Corrective" },
];

const categoryOptions = [
  { value: "itgc", label: "ITGC" },
  { value: "business_process", label: "Business Process" },
  { value: "entity_level", label: "Entity Level" },
  { value: "transaction", label: "Transaction" },
];

const assertionOptions = [
  { value: "existence", label: "Existence" },
  { value: "completeness", label: "Completeness" },
  { value: "valuation", label: "Valuation" },
  { value: "rights", label: "Rights & Obligations" },
  { value: "presentation", label: "Presentation" },
  { value: "cutoff", label: "Cutoff" },
];

const frequencyOptions = [
  { value: "continuous", label: "Continuous" },
  { value: "monthly", label: "Monthly" },
  { value: "quarterly", label: "Quarterly" },
  { value: "annually", label: "Annually" },
];

const effectivenessOptions = [
  { value: "effective", label: "Effective" },
  { value: "partially_effective", label: "Partially Effective" },
  { value: "ineffective", label: "Ineffective" },
  { value: "not_tested", label: "Not Tested" },
];

const deficiencyTypeOptions = [
  { value: "none", label: "None" },
  { value: "significant_deficiency", label: "Significant Deficiency" },
  { value: "material_weakness", label: "Material Weakness" },
];

const riskLevelOptions = [
  { value: "high", label: "High" },
  { value: "medium", label: "Medium" },
  { value: "low", label: "Low" },
];

const CHART_COLORS = [
  "hsl(142, 71%, 45%)",
  "hsl(38, 92%, 50%)",
  "hsl(0, 84%, 60%)",
  "hsl(217, 91%, 60%)",
];

function getEffectiveness(control: SoxControl): string {
  return control.testResults?.effectiveness || control.status || "not_tested";
}

function getAssertion(control: SoxControl): string {
  return control.testResults?.assertion || "";
}

function getDeficiencyType(control: SoxControl): string {
  if (control.materialWeakness) return "material_weakness";
  if (control.significantDeficiency) return "significant_deficiency";
  return "none";
}

const effectivenessBadge: Record<string, { variant: "default" | "secondary" | "destructive" | "outline"; label: string }> = {
  effective: { variant: "default", label: "Effective" },
  partially_effective: { variant: "secondary", label: "Partially Effective" },
  ineffective: { variant: "destructive", label: "Ineffective" },
  not_tested: { variant: "outline", label: "Not Tested" },
};

const soxFormSchema = z.object({
  controlId: z.string().min(1, "Control ID is required"),
  name: z.string().min(1, "Name is required"),
  description: z.string().optional(),
  controlType: z.string().min(1, "Control type is required"),
  category: z.string().min(1, "Category is required"),
  assertion: z.string().optional(),
  controlObjective: z.string().optional(),
  testingFrequency: z.string().min(1, "Testing frequency is required"),
  effectiveness: z.string().min(1, "Effectiveness is required"),
  lastTestedDate: z.string().optional(),
  nextTestDate: z.string().optional(),
  deficiencyType: z.string().optional(),
  remediationPlan: z.string().optional(),
  controlOwner: z.string().optional(),
  riskOfMaterialMisstatement: z.string().optional(),
  keyControl: z.boolean().optional(),
});

type SoxFormValues = z.infer<typeof soxFormSchema>;

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "-";
  return new Date(dateStr).toLocaleDateString();
}

export default function SoxCompliancePage() {
  const { toast } = useToast();
  const { currentTenantId } = useTenant();
  const [searchQuery, setSearchQuery] = useState("");
  const [effectivenessFilter, setEffectivenessFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingControl, setEditingControl] = useState<SoxControl | null>(null);

  const { data: controls = [], isLoading } = useQuery<SoxControl[]>({
    queryKey: ["/api/sox-controls", currentTenantId],
  });

  const form = useForm<SoxFormValues>({
    resolver: zodResolver(soxFormSchema),
    defaultValues: {
      controlId: "",
      name: "",
      description: "",
      controlType: "preventive",
      category: "itgc",
      assertion: "",
      controlObjective: "",
      testingFrequency: "quarterly",
      effectiveness: "not_tested",
      lastTestedDate: "",
      nextTestDate: "",
      deficiencyType: "none",
      remediationPlan: "",
      controlOwner: "",
      riskOfMaterialMisstatement: "medium",
      keyControl: false,
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: SoxFormValues) => {
      const payload = {
        tenantId: currentTenantId,
        controlId: data.controlId,
        name: data.name,
        description: data.description || null,
        controlType: data.controlType,
        category: data.category,
        processArea: data.category,
        frequency: data.testingFrequency,
        status: data.effectiveness,
        owner: data.controlOwner || null,
        lastTestDate: data.lastTestedDate ? new Date(data.lastTestedDate).toISOString() : null,
        nextTestDate: data.nextTestDate ? new Date(data.nextTestDate).toISOString() : null,
        materialWeakness: data.deficiencyType === "material_weakness",
        significantDeficiency: data.deficiencyType === "significant_deficiency",
        testResults: {
          effectiveness: data.effectiveness,
          assertion: data.assertion,
          controlObjective: data.controlObjective,
          riskOfMaterialMisstatement: data.riskOfMaterialMisstatement,
          keyControl: data.keyControl,
        },
        deficiencies: data.deficiencyType !== "none" ? {
          type: data.deficiencyType,
          remediationPlan: data.remediationPlan,
        } : null,
      };
      if (editingControl) {
        return apiRequest("PATCH", `/api/sox-controls/${editingControl.id}`, payload);
      }
      return apiRequest("POST", "/api/sox-controls", payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/sox-controls"] });
      setIsDialogOpen(false);
      setEditingControl(null);
      form.reset();
      toast({ title: editingControl ? "Control updated" : "Control created" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to save control", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/sox-controls/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/sox-controls"] });
      toast({ title: "Control deleted" });
    },
    onError: (error: any) => {
      toast({ title: "Failed to delete control", description: error.message, variant: "destructive" });
    },
  });

  const openCreate = () => {
    setEditingControl(null);
    form.reset({
      controlId: "",
      name: "",
      description: "",
      controlType: "preventive",
      category: "itgc",
      assertion: "",
      controlObjective: "",
      testingFrequency: "quarterly",
      effectiveness: "not_tested",
      lastTestedDate: "",
      nextTestDate: "",
      deficiencyType: "none",
      remediationPlan: "",
      controlOwner: "",
      riskOfMaterialMisstatement: "medium",
      keyControl: false,
    });
    setIsDialogOpen(true);
  };

  const openEdit = (control: SoxControl) => {
    setEditingControl(control);
    const eff = getEffectiveness(control);
    const defType = getDeficiencyType(control);
    form.reset({
      controlId: control.controlId,
      name: control.name,
      description: control.description || "",
      controlType: control.controlType || "preventive",
      category: control.category || "itgc",
      assertion: getAssertion(control) || "",
      controlObjective: control.testResults?.controlObjective || "",
      testingFrequency: control.frequency || "quarterly",
      effectiveness: eff,
      lastTestedDate: control.lastTestDate ? new Date(control.lastTestDate).toISOString().split("T")[0] : "",
      nextTestDate: control.nextTestDate ? new Date(control.nextTestDate).toISOString().split("T")[0] : "",
      deficiencyType: defType,
      remediationPlan: control.deficiencies?.remediationPlan || "",
      controlOwner: control.owner || "",
      riskOfMaterialMisstatement: control.testResults?.riskOfMaterialMisstatement || "medium",
      keyControl: control.testResults?.keyControl || false,
    });
    setIsDialogOpen(true);
  };

  const filteredControls = useMemo(() => {
    return controls.filter((c) => {
      const eff = getEffectiveness(c);
      const matchesSearch =
        !searchQuery ||
        c.controlId.toLowerCase().includes(searchQuery.toLowerCase()) ||
        c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (c.description || "").toLowerCase().includes(searchQuery.toLowerCase());
      const matchesEffectiveness = effectivenessFilter === "all" || eff === effectivenessFilter;
      const matchesCategory = categoryFilter === "all" || c.category === categoryFilter;
      return matchesSearch && matchesEffectiveness && matchesCategory;
    });
  }, [controls, searchQuery, effectivenessFilter, categoryFilter]);

  const stats = useMemo(() => {
    const total = controls.length;
    let effective = 0;
    let deficient = 0;
    let materialWeaknesses = 0;
    const effectivenessDistribution: Record<string, number> = {
      effective: 0,
      partially_effective: 0,
      ineffective: 0,
      not_tested: 0,
    };

    controls.forEach((c) => {
      const eff = getEffectiveness(c);
      if (eff === "effective") effective++;
      if (eff === "ineffective" || eff === "partially_effective") deficient++;
      if (c.materialWeakness) materialWeaknesses++;
      effectivenessDistribution[eff] = (effectivenessDistribution[eff] || 0) + 1;
    });

    return { total, effective, deficient, materialWeaknesses, effectivenessDistribution };
  }, [controls]);

  const pieData = useMemo(() => {
    return [
      { name: "Effective", value: stats.effectivenessDistribution.effective, color: CHART_COLORS[0] },
      { name: "Partially Effective", value: stats.effectivenessDistribution.partially_effective, color: CHART_COLORS[1] },
      { name: "Ineffective", value: stats.effectivenessDistribution.ineffective, color: CHART_COLORS[2] },
      { name: "Not Tested", value: stats.effectivenessDistribution.not_tested, color: CHART_COLORS[3] },
    ].filter((d) => d.value > 0);
  }, [stats]);

  const assertionGrid = useMemo(() => {
    const grid: Record<string, string[]> = {};
    assertionOptions.forEach((a) => {
      grid[a.value] = [];
    });
    controls.forEach((c) => {
      const assertion = getAssertion(c);
      if (assertion && grid[assertion]) {
        grid[assertion].push(c.controlId);
      }
    });
    return grid;
  }, [controls]);

  if (isLoading) {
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
    <div className="p-6 space-y-6" data-testid="sox-compliance-page">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold" data-testid="text-page-title">SOX Compliance</h1>
          <p className="text-muted-foreground">Manage Sarbanes-Oxley internal controls and testing</p>
        </div>
        <Button onClick={openCreate} data-testid="button-create-control">
          <Plus className="h-4 w-4 mr-2" /> New Control
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card data-testid="card-total-controls">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-primary/10">
                <Shield className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="stat-total-controls">{stats.total}</p>
                <p className="text-xs text-muted-foreground">Total SOX Controls</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card data-testid="card-effective-controls">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-emerald-500/10">
                <CheckCircle className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="stat-effective-controls">{stats.effective}</p>
                <p className="text-xs text-muted-foreground">Effective Controls</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card data-testid="card-deficient-controls">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-amber-500/10">
                <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="stat-deficient-controls">{stats.deficient}</p>
                <p className="text-xs text-muted-foreground">Deficient Controls</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card data-testid="card-material-weaknesses">
          <CardContent className="p-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-lg bg-destructive/10">
                <XCircle className="h-5 w-5 text-destructive" />
              </div>
              <div>
                <p className="text-2xl font-bold" data-testid="stat-material-weaknesses">{stats.materialWeaknesses}</p>
                <p className="text-xs text-muted-foreground">Material Weaknesses</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-1" data-testid="card-effectiveness-chart">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-base">Effectiveness Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            {pieData.length > 0 ? (
              <ResponsiveContainer width="100%" height={220}>
                <PieChart>
                  <Pie data={pieData} cx="50%" cy="50%" innerRadius={50} outerRadius={80} paddingAngle={3} dataKey="value">
                    {pieData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                  <RechartsTooltip />
                </PieChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex items-center justify-center h-[220px] text-muted-foreground text-sm">
                No data available
              </div>
            )}
            <div className="flex flex-wrap gap-3 mt-2 justify-center">
              {pieData.map((entry) => (
                <div key={entry.name} className="flex items-center gap-1.5 text-xs">
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: entry.color }} />
                  <span className="text-muted-foreground">{entry.name}: {entry.value}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2" data-testid="card-assertions-grid">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-base flex items-center gap-2">
              <Scale className="h-4 w-4" /> SOX Assertions Mapping
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
              {assertionOptions.map((assertion) => {
                const mapped = assertionGrid[assertion.value] || [];
                return (
                  <div
                    key={assertion.value}
                    className="p-3 rounded-lg border bg-muted/30"
                    data-testid={`assertion-cell-${assertion.value}`}
                  >
                    <p className="text-sm font-medium mb-1">{assertion.label}</p>
                    <p className="text-2xl font-bold">{mapped.length}</p>
                    <p className="text-xs text-muted-foreground">
                      {mapped.length === 1 ? "control" : "controls"}
                    </p>
                    {mapped.length > 0 && (
                      <div className="flex flex-wrap gap-1 mt-2">
                        {mapped.slice(0, 3).map((cid) => (
                          <Badge key={cid} variant="secondary" className="text-xs">
                            {cid}
                          </Badge>
                        ))}
                        {mapped.length > 3 && (
                          <Badge variant="outline" className="text-xs">
                            +{mapped.length - 3}
                          </Badge>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card data-testid="card-controls-table">
        <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-4">
          <CardTitle className="text-base flex items-center gap-2">
            <FileText className="h-4 w-4" /> SOX Controls
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-3 mb-4 flex-wrap">
            <div className="relative flex-1 min-w-[200px] max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search controls..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9"
                data-testid="input-search-controls"
              />
            </div>
            <Select value={effectivenessFilter} onValueChange={setEffectivenessFilter}>
              <SelectTrigger className="w-48" data-testid="select-filter-effectiveness">
                <SelectValue placeholder="Effectiveness" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Effectiveness</SelectItem>
                {effectivenessOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select value={categoryFilter} onValueChange={setCategoryFilter}>
              <SelectTrigger className="w-48" data-testid="select-filter-category">
                <SelectValue placeholder="Category" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Categories</SelectItem>
                {categoryOptions.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {filteredControls.length === 0 ? (
            <div className="text-center py-12">
              <Shield className="h-12 w-12 mx-auto mb-4 text-muted-foreground" />
              <h3 className="text-lg font-semibold mb-2" data-testid="text-empty-state">No Controls Found</h3>
              <p className="text-muted-foreground mb-4">
                {searchQuery || effectivenessFilter !== "all" || categoryFilter !== "all"
                  ? "No controls match your search criteria"
                  : "Create your first SOX control to get started"}
              </p>
              <Button onClick={openCreate} data-testid="button-create-first-control">
                <Plus className="h-4 w-4 mr-2" /> Create Control
              </Button>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Control ID</TableHead>
                    <TableHead>Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Category</TableHead>
                    <TableHead>Assertion</TableHead>
                    <TableHead>Frequency</TableHead>
                    <TableHead>Effectiveness</TableHead>
                    <TableHead>Last Tested</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredControls.map((control) => {
                    const eff = getEffectiveness(control);
                    const badge = effectivenessBadge[eff] || effectivenessBadge.not_tested;
                    const assertion = getAssertion(control);
                    return (
                      <TableRow key={control.id} data-testid={`row-control-${control.id}`}>
                        <TableCell className="font-mono text-sm" data-testid={`text-control-id-${control.id}`}>
                          {control.controlId}
                        </TableCell>
                        <TableCell className="font-medium" data-testid={`text-control-name-${control.id}`}>
                          {control.name}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="capitalize">
                            {control.controlType || "-"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary" className="capitalize">
                            {(control.category || "-").replace("_", " ")}
                          </Badge>
                        </TableCell>
                        <TableCell className="capitalize">{assertion ? assertionOptions.find(a => a.value === assertion)?.label || assertion : "-"}</TableCell>
                        <TableCell className="capitalize">{control.frequency || "-"}</TableCell>
                        <TableCell>
                          <Badge variant={badge.variant} data-testid={`badge-effectiveness-${control.id}`}>
                            {badge.label}
                          </Badge>
                        </TableCell>
                        <TableCell>{formatDate(control.lastTestDate)}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button size="icon" variant="ghost" onClick={() => openEdit(control)} data-testid={`button-edit-${control.id}`}>
                                  <Edit className="h-4 w-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Edit</TooltipContent>
                            </Tooltip>
                            <Tooltip>
                              <TooltipTrigger asChild>
                                <Button size="icon" variant="ghost" onClick={() => deleteMutation.mutate(control.id)} data-testid={`button-delete-${control.id}`}>
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              </TooltipTrigger>
                              <TooltipContent>Delete</TooltipContent>
                            </Tooltip>
                          </div>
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

      <Dialog open={isDialogOpen} onOpenChange={(open) => { setIsDialogOpen(open); if (!open) setEditingControl(null); }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingControl ? "Edit" : "Create"} SOX Control</DialogTitle>
            <DialogDescription>
              {editingControl ? "Update the SOX control details" : "Add a new SOX internal control"}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit((data) => createMutation.mutate(data))} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="controlId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Control ID</FormLabel>
                      <FormControl>
                        <Input placeholder="SOX-001" {...field} data-testid="input-control-id" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Name</FormLabel>
                      <FormControl>
                        <Input placeholder="Control name" {...field} data-testid="input-control-name" />
                      </FormControl>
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
                      <Textarea placeholder="Describe the control..." {...field} data-testid="textarea-description" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-4">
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
                          {controlTypeOptions.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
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
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-category">
                            <SelectValue placeholder="Select category" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {categoryOptions.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="assertion"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Assertion</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-assertion">
                            <SelectValue placeholder="Select assertion" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {assertionOptions.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="testingFrequency"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Testing Frequency</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-testing-frequency">
                            <SelectValue placeholder="Select frequency" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {frequencyOptions.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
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
                name="controlObjective"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Control Objective</FormLabel>
                    <FormControl>
                      <Textarea placeholder="What this control aims to achieve..." {...field} data-testid="textarea-control-objective" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="effectiveness"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Effectiveness</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-effectiveness">
                            <SelectValue placeholder="Select effectiveness" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {effectivenessOptions.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="deficiencyType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Deficiency Type</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-deficiency-type">
                            <SelectValue placeholder="Select deficiency" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {deficiencyTypeOptions.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="lastTestedDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Last Tested Date</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} data-testid="input-last-tested-date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="nextTestDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Next Test Date</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} data-testid="input-next-test-date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <FormField
                control={form.control}
                name="remediationPlan"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Remediation Plan</FormLabel>
                    <FormControl>
                      <Textarea placeholder="Steps to remediate deficiency..." {...field} data-testid="textarea-remediation-plan" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="controlOwner"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Control Owner</FormLabel>
                      <FormControl>
                        <Input placeholder="Owner name or ID" {...field} data-testid="input-control-owner" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="riskOfMaterialMisstatement"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Risk of Material Misstatement</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-risk-level">
                            <SelectValue placeholder="Select risk level" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {riskLevelOptions.map((opt) => (
                            <SelectItem key={opt.value} value={opt.value}>{opt.label}</SelectItem>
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
                name="keyControl"
                render={({ field }) => (
                  <FormItem className="flex items-center gap-3 space-y-0 rounded-lg border p-3">
                    <FormControl>
                      <Switch checked={field.value} onCheckedChange={field.onChange} data-testid="switch-key-control" />
                    </FormControl>
                    <div>
                      <FormLabel className="mb-0">Key Control</FormLabel>
                      <p className="text-xs text-muted-foreground">Mark this as a key control for SOX compliance</p>
                    </div>
                  </FormItem>
                )}
              />

              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setIsDialogOpen(false)} data-testid="button-cancel">
                  Cancel
                </Button>
                <Button type="submit" disabled={createMutation.isPending} data-testid="button-submit">
                  {createMutation.isPending ? (
                    <Clock className="h-4 w-4 mr-2 animate-spin" />
                  ) : null}
                  {editingControl ? "Update" : "Create"} Control
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}