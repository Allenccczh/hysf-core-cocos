export var CommandState;
(function (CommandState) {
    CommandState["Created"] = "Created";
    CommandState["Running"] = "Running";
    CommandState["Succeeded"] = "Succeeded";
    CommandState["Failed"] = "Failed";
    CommandState["Canceled"] = "Canceled";
})(CommandState || (CommandState = {}));
export var CommandQueueMode;
(function (CommandQueueMode) {
    CommandQueueMode["Sequential"] = "Sequential";
    CommandQueueMode["Concurrent"] = "Concurrent";
})(CommandQueueMode || (CommandQueueMode = {}));
