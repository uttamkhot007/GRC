import { useState, useMemo } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useTenant } from "@/contexts/tenant-context";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Flag,
  AlertTriangle,
  Shield,
  Plus,
  Search,
  Clock,
  CheckCircle,
  XCircle,
  FileText,
  User,
  Pencil,
  Trash2,
  Loader2,
} from "lucide-react";
import type { IssueException } from "@shared/schema";

const issueTypes = ["issue", "exception", "waiver", "compensating_control", "risk_acceptance"] as const;
const severities = ["critical", "high", "medium", "low"] as const;
const statuses = ["open", "under_review", "approved", "rejected", "remediated", "closed", "expired"] as const;

const formSchema = z.object({
  title: z.string().min(1, "Title is required"),
  description: z.string().optional(),
  issueType: z.string().min(1, "Type is required"),
  severity: z.string().default("medium"),
  status: z.string().default("open"),
  category: z.string().optional(),
  source: z.string().optional(),
  raisedBy: z.string().optional(),
  assignedTo: z.string().optional(),
  dueDate: z.string().optional(),
  compensatingControls: z.string().optional(),
  justification: z.string().optional(),
  approvedBy: z.string().optional(),
  approvalDate: z.string().optional(),
  expirationDate: z.string().optional(),
  remediationPlan: z.string().optional(),
  relatedControlId: z.string().optional(),
  relatedRiskId: z.string().optional(),
});

type FormValues = z.infer<typeof formSchema>;

function getTypeBadgeClasses(type: string) {
  switch (type) {
    case "issue":
      return "bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300";
    case "exception":
      return "bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-300";
    case "waiver":
      return "bg-purple-100 text-purple-800 dark:bg-purple-900/30 dark:text-purple-300";
    case "compensating_control":
      return "bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-300";
    case "risk_acceptance":
      return "bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300";
    default:
      return "";
  }
}

function getSeverityBadgeVariant(severity: string) {
  switch (severity) {
    case "critical":
      return "destructive" as const;
    case "high":
      return "destructive" as const;
    case "medium":
      return "secondary" as const;
    case "low":
      return "outline" as const;
    default:
      return "secondary" as const;
  }
}

function getStatusIcon(status: string) {
  switch (status) {
    case "open":
      return <AlertTriangle className="w-3.5 h-3.5" />;
    case "under_review":
      return <Clock className="w-3.5 h-3.5" />;
    case "approved":
      return <CheckCircle className="w-3.5 h-3.5" />;
    case "rejected":
      return <XCircle className="w-3.5 h-3.5" />;
    case "remediated":
      return <Shield className="w-3.5 h-3.5" />;
    case "closed":
      return <CheckCircle className="w-3.5 h-3.5" />;
    case "expired":
      return <Clock className="w-3.5 h-3.5" />;
    default:
      return <FileText className="w-3.5 h-3.5" />;
  }
}

function isOverdue(item: IssueException): boolean {
  if (!item.reviewDate) return false;
  if (item.status === "closed" || item.status === "remediated") return false;
  return new Date(item.reviewDate) < new Date();
}

function formatLabel(str: string) {
  return str.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

export default function IssueExceptionsPage() {
  const { currentTenantId } = useTenant();
  const { toast } = useToast();
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<IssueException | null>(null);

  const { data: items = [], isLoading } = useQuery<IssueException[]>({
    queryKey: ["/api/issue-exceptions"],
  });

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      description: "",
      issueType: "issue",
      severity: "medium",
      status: "open",
      category: "",
      source: "",
      raisedBy: "",
      assignedTo: "",
      dueDate: "",
      compensatingControls: "",
      justification: "",
      approvedBy: "",
      approvalDate: "",
      expirationDate: "",
      remediationPlan: "",
      relatedControlId: "",
      relatedRiskId: "",
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: FormValues) => {
      const payload = {
        tenantId: currentTenantId,
        title: data.title,
        description: data.description || null,
        issueType: data.issueType,
        severity: data.severity,
        status: data.status,
        entityType: data.category || null,
        compensatingControls: data.compensatingControls || null,
        justification: data.justification || null,
        reviewDate: data.dueDate ? new Date(data.dueDate).toISOString() : null,
        expirationDate: data.expirationDate ? new Date(data.expirationDate).toISOString() : null,
      };
      return apiRequest("POST", "/api/issue-exceptions", payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/issue-exceptions"] });
      toast({ title: "Created", description: "Issue/Exception created successfully." });
      closeDialog();
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: FormValues }) => {
      const payload = {
        title: data.title,
        description: data.description || null,
        issueType: data.issueType,
        severity: data.severity,
        status: data.status,
        entityType: data.category || null,
        compensatingControls: data.compensatingControls || null,
        justification: data.justification || null,
        reviewDate: data.dueDate ? new Date(data.dueDate).toISOString() : null,
        expirationDate: data.expirationDate ? new Date(data.expirationDate).toISOString() : null,
      };
      return apiRequest("PATCH", `/api/issue-exceptions/${id}`, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/issue-exceptions"] });
      toast({ title: "Updated", description: "Issue/Exception updated successfully." });
      closeDialog();
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return apiRequest("DELETE", `/api/issue-exceptions/${id}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/issue-exceptions"] });
      toast({ title: "Deleted", description: "Item deleted successfully." });
    },
    onError: (error: Error) => {
      toast({ title: "Error", description: error.message, variant: "destructive" });
    },
  });

  function openCreateDialog() {
    setEditingItem(null);
    form.reset({
      title: "",
      description: "",
      issueType: "issue",
      severity: "medium",
      status: "open",
      category: "",
      source: "",
      raisedBy: "",
      assignedTo: "",
      dueDate: "",
      compensatingControls: "",
      justification: "",
      approvedBy: "",
      approvalDate: "",
      expirationDate: "",
      remediationPlan: "",
      relatedControlId: "",
      relatedRiskId: "",
    });
    setDialogOpen(true);
  }

  function openEditDialog(item: IssueException) {
    setEditingItem(item);
    form.reset({
      title: item.title,
      description: item.description || "",
      issueType: item.issueType,
      severity: item.severity || "medium",
      status: item.status || "open",
      category: item.entityType || "",
      source: "",
      raisedBy: "",
      assignedTo: "",
      dueDate: item.reviewDate ? new Date(item.reviewDate).toISOString().split("T")[0] : "",
      compensatingControls: item.compensatingControls || "",
      justification: item.justification || "",
      approvedBy: "",
      approvalDate: "",
      expirationDate: item.expirationDate ? new Date(item.expirationDate).toISOString().split("T")[0] : "",
      remediationPlan: "",
      relatedControlId: item.entityId || "",
      relatedRiskId: "",
    });
    setDialogOpen(true);
  }

  function closeDialog() {
    setDialogOpen(false);
    setEditingItem(null);
    form.reset();
  }

  function onSubmit(data: FormValues) {
    if (editingItem) {
      updateMutation.mutate({ id: editingItem.id, data });
    } else {
      createMutation.mutate(data);
    }
  }

  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesSearch =
        !searchQuery ||
        item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (item.description || "").toLowerCase().includes(searchQuery.toLowerCase());
      const matchesType = typeFilter === "all" || item.issueType === typeFilter;
      const matchesSeverity = severityFilter === "all" || item.severity === severityFilter;
      const matchesStatus = statusFilter === "all" || item.status === statusFilter;
      return matchesSearch && matchesType && matchesSeverity && matchesStatus;
    });
  }, [items, searchQuery, typeFilter, severityFilter, statusFilter]);

  const totalCount = items.length;
  const openCount = items.filter((i) => i.status === "open").length;
  const approvedCount = items.filter((i) => i.status === "approved").length;
  const overdueCount = items.filter(isOverdue).length;

  const isMutating = createMutation.isPending || updateMutation.isPending;

  if (isLoading) {
    return (
      <div className="p-6 space-y-6" data-testid="loading-skeleton">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <Card key={i}>
              <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
                <Skeleton className="h-4 w-24" />
                <Skeleton className="h-4 w-4" />
              </CardHeader>
              <CardContent>
                <Skeleton className="h-8 w-16" />
              </CardContent>
            </Card>
          ))}
        </div>
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6" data-testid="page-issue-exceptions">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold" data-testid="text-page-title">Issue & Exception Management</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Track and manage issues, exceptions, waivers, and risk acceptances
          </p>
        </div>
        <Button onClick={openCreateDialog} data-testid="button-create-item">
          <Plus className="w-4 h-4 mr-2" />
          New Item
        </Button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card data-testid="card-total">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Issues/Exceptions</CardTitle>
            <FileText className="w-4 h-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="stat-total">{totalCount}</div>
          </CardContent>
        </Card>

        <Card data-testid="card-open">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Open Issues</CardTitle>
            <AlertTriangle className="w-4 h-4 text-orange-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="stat-open">{openCount}</div>
          </CardContent>
        </Card>

        <Card data-testid="card-approved">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Approved Exceptions</CardTitle>
            <CheckCircle className="w-4 h-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold" data-testid="stat-approved">{approvedCount}</div>
          </CardContent>
        </Card>

        <Card data-testid="card-overdue">
          <CardHeader className="flex flex-row items-center justify-between gap-1 space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Overdue Items</CardTitle>
            <Clock className="w-4 h-4 text-red-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-red-600 dark:text-red-400" data-testid="stat-overdue">{overdueCount}</div>
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px] max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search issues & exceptions..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9"
            data-testid="input-search"
          />
        </div>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-[180px]" data-testid="select-type-filter">
            <SelectValue placeholder="All Types" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            {issueTypes.map((t) => (
              <SelectItem key={t} value={t}>{formatLabel(t)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={severityFilter} onValueChange={setSeverityFilter}>
          <SelectTrigger className="w-[160px]" data-testid="select-severity-filter">
            <SelectValue placeholder="All Severities" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Severities</SelectItem>
            {severities.map((s) => (
              <SelectItem key={s} value={s}>{formatLabel(s)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[160px]" data-testid="select-status-filter">
            <SelectValue placeholder="All Statuses" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Statuses</SelectItem>
            {statuses.map((s) => (
              <SelectItem key={s} value={s}>{formatLabel(s)}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table data-testid="table-issue-exceptions">
            <TableHeader>
              <TableRow>
                <TableHead>Title</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Severity</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Raised By</TableHead>
                <TableHead>Assigned To</TableHead>
                <TableHead>Due Date</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} className="text-center py-8 text-muted-foreground">
                    {items.length === 0
                      ? "No issues or exceptions yet. Click 'New Item' to create one."
                      : "No items match the current filters."}
                  </TableCell>
                </TableRow>
              ) : (
                filteredItems.map((item) => {
                  const overdue = isOverdue(item);
                  return (
                    <TableRow
                      key={item.id}
                      className={overdue ? "bg-red-50/50 dark:bg-red-950/20" : ""}
                      data-testid={`row-item-${item.id}`}
                    >
                      <TableCell className="font-medium max-w-[200px] truncate" data-testid={`text-title-${item.id}`}>
                        <div className="flex items-center gap-2">
                          {overdue && <Flag className="w-3.5 h-3.5 text-red-500 shrink-0" />}
                          {item.title}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="secondary"
                          className={`text-xs no-default-hover-elevate no-default-active-elevate ${getTypeBadgeClasses(item.issueType)}`}
                          data-testid={`badge-type-${item.id}`}
                        >
                          {formatLabel(item.issueType)}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={getSeverityBadgeVariant(item.severity || "medium")} className="text-xs" data-testid={`badge-severity-${item.id}`}>
                          {formatLabel(item.severity || "medium")}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1.5 text-sm" data-testid={`text-status-${item.id}`}>
                          {getStatusIcon(item.status || "open")}
                          <span>{formatLabel(item.status || "open")}</span>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground" data-testid={`text-category-${item.id}`}>
                        {item.entityType || "-"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground" data-testid={`text-raised-by-${item.id}`}>
                        {item.requestedBy || "-"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground" data-testid={`text-assigned-to-${item.id}`}>
                        {item.approvedBy || "-"}
                      </TableCell>
                      <TableCell data-testid={`text-due-date-${item.id}`}>
                        {item.reviewDate ? (
                          <span className={overdue ? "text-red-600 dark:text-red-400 font-medium" : "text-sm text-muted-foreground"}>
                            {new Date(item.reviewDate).toLocaleDateString()}
                          </span>
                        ) : (
                          <span className="text-sm text-muted-foreground">-</span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground" data-testid={`text-created-${item.id}`}>
                        {item.createdAt ? new Date(item.createdAt).toLocaleDateString() : "-"}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1">
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => openEditDialog(item)}
                            data-testid={`button-edit-${item.id}`}
                          >
                            <Pencil className="w-4 h-4" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            onClick={() => deleteMutation.mutate(item.id)}
                            data-testid={`button-delete-${item.id}`}
                          >
                            <Trash2 className="w-4 h-4" />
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

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {editingItem ? <Pencil className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
              {editingItem ? "Edit Item" : "Create New Item"}
            </DialogTitle>
            <DialogDescription>
              {editingItem
                ? "Update the details of this issue or exception."
                : "Add a new issue, exception, waiver, or risk acceptance."}
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="title"
                  render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Title</FormLabel>
                      <FormControl>
                        <Input placeholder="Enter title" {...field} data-testid="input-title" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Description</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Describe the issue or exception..." {...field} data-testid="input-description" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="issueType"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Type</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger data-testid="select-type">
                            <SelectValue placeholder="Select type" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {issueTypes.map((t) => (
                            <SelectItem key={t} value={t}>{formatLabel(t)}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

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
                          {severities.map((s) => (
                            <SelectItem key={s} value={s}>{formatLabel(s)}</SelectItem>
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
                          {statuses.map((s) => (
                            <SelectItem key={s} value={s}>{formatLabel(s)}</SelectItem>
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
                      <FormControl>
                        <Input placeholder="e.g., Security, Compliance" {...field} data-testid="input-category" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="source"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Source</FormLabel>
                      <FormControl>
                        <Input placeholder="e.g., Audit, Assessment" {...field} data-testid="input-source" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="raisedBy"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Raised By</FormLabel>
                      <FormControl>
                        <Input placeholder="Person who raised this" {...field} data-testid="input-raised-by" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="assignedTo"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Assigned To</FormLabel>
                      <FormControl>
                        <Input placeholder="Person assigned" {...field} data-testid="input-assigned-to" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="dueDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Due Date</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} data-testid="input-due-date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="compensatingControls"
                  render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Compensating Controls</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Describe compensating controls..." {...field} data-testid="input-compensating-controls" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="justification"
                  render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Justification</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Provide justification..." {...field} data-testid="input-justification" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="approvedBy"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Approved By</FormLabel>
                      <FormControl>
                        <Input placeholder="Approver name" {...field} data-testid="input-approved-by" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="approvalDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Approval Date</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} data-testid="input-approval-date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="expirationDate"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Expiration Date</FormLabel>
                      <FormControl>
                        <Input type="date" {...field} data-testid="input-expiration-date" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="remediationPlan"
                  render={({ field }) => (
                    <FormItem className="col-span-2">
                      <FormLabel>Remediation Plan</FormLabel>
                      <FormControl>
                        <Textarea placeholder="Describe remediation steps..." {...field} data-testid="input-remediation-plan" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="relatedControlId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Related Control ID</FormLabel>
                      <FormControl>
                        <Input placeholder="Control reference" {...field} data-testid="input-related-control" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="relatedRiskId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Related Risk ID</FormLabel>
                      <FormControl>
                        <Input placeholder="Risk reference" {...field} data-testid="input-related-risk" />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>

              <DialogFooter>
                <Button type="button" variant="outline" onClick={closeDialog} data-testid="button-cancel">
                  Cancel
                </Button>
                <Button type="submit" disabled={isMutating} data-testid="button-submit">
                  {isMutating && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
                  {editingItem ? "Update" : "Create"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
