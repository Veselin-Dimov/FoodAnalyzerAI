/**
 * Клиентска логика на FoodAnalyzerAI с jQuery и Bootstrap 5.
 * Изпраща изображение към синхронния или асинхронния Python ендпойнт,
 * визуализира върнатия JSON обект и генерира таблица с макронутриентите.
 */

$(function () {
    let latestJsonData = null;
    let selectedSampleBlob = null;

    // Задача 1: цвят на значката за алергените от условието; всички останали са сиви
    const ALLERGEN_BADGE_CLASSES = {
        "глутен": "text-bg-warning",
        "яйца": "text-bg-info",
        "млечни продукти": "text-bg-primary",
        "ядки": "text-bg-danger",
        "соя": "text-bg-success"
    };
    const DEFAULT_ALLERGEN_BADGE_CLASS = "text-bg-secondary";

    function showError(message) {
        $("#alertMessage").text(message);
        $("#alertContainer").removeClass("d-none");
    }

    function hideError() {
        $("#alertContainer").addClass("d-none");
    }

    $("#closeAlertBtn").on("click", function () {
        hideError();
    });

    function syntaxHighlightJson(jsonObj) {
        const pretty = JSON.stringify(jsonObj, null, 2)
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;");

        return pretty.replace(
            /("(\\u[a-zA-Z0-9]{4}|\\[^u]|[^\\"])*"(\s*:)?|\b(true|false|null)\b|-?\d+(?:\.\d*)?(?:[eE][+\-]?\d+)?)/g,
            function (match) {
                let cls = "json-number";
                if (/^"/.test(match)) {
                    cls = /:$/.test(match) ? "json-key" : "json-string";
                } else if (/true|false|null/.test(match)) {
                    cls = "json-boolean";
                }
                return '<span class="' + cls + '">' + match + "</span>";
            }
        );
    }

    function showImagePreview(fileOrBlob, fileName) {
        const reader = new FileReader();
        reader.onload = function (e) {
            $("#imagePreview").attr("src", e.target.result);
            $("#previewWrapper").removeClass("d-none");
            const sizeKb = (fileOrBlob.size / 1024).toFixed(1);
            $("#fileInfoBadge")
                .text(fileName + " (" + sizeKb + " KB)")
                .removeClass("d-none");
        };
        reader.readAsDataURL(fileOrBlob);
    }

    // Обработка на избор на файл
    $("#imageInput").on("change", function () {
        hideError();
        selectedSampleBlob = null;
        const files = this.files;
        if (files && files.length > 0) {
            showImagePreview(files[0], files[0].name);
        }
    });

    // Drag & Drop поддръжка с jQuery
    const $dropZone = $("#dropZone");
    $dropZone.on("dragover dragenter", function (e) {
        e.preventDefault();
        e.stopPropagation();
        $dropZone.addClass("dragover");
    });

    $dropZone.on("dragleave drop", function (e) {
        e.preventDefault();
        e.stopPropagation();
        $dropZone.removeClass("dragover");
    });

    $dropZone.on("drop", function (e) {
        const dt = e.originalEvent.dataTransfer;
        if (dt && dt.files && dt.files.length > 0) {
            $("#imageInput")[0].files = dt.files;
            $("#imageInput").trigger("change");
        }
    });

    // Зареждане на вградената примерна снимка за бърз тест
    $("#loadSampleBtn").on("click", function () {
        hideError();
        fetch("/static/img/sample_meal.png")
            .then(function (res) {
                if (!res.ok) {
                    throw new Error("Неуспешно зареждане на примерната снимка.");
                }
                return res.blob();
            })
            .then(function (blob) {
                selectedSampleBlob = blob;
                $("#imageInput").val("");
                showImagePreview(blob, "sample_meal.png");
            })
            .catch(function (err) {
                showError(err.message);
            });
    });

    // Задача 3: ширина, aria-valuenow и текст на един сегмент от лентата progress-stacked
    function setKcalShare(segmentSelector, macroKcal, totalMacroKcal) {
        const percent = totalMacroKcal > 0 ? (macroKcal / totalMacroKcal) * 100 : 0;
        $(segmentSelector)
            .css("width", percent + "%")
            .attr("aria-valuenow", Math.round(percent))
            .find(".progress-bar")
            .text(percent > 0 ? Math.round(percent) + "%" : "");
    }

    // Рендериране на резултата в JSON панела и Bootstrap таблицата
    function renderAnalysisResult(data) {
        latestJsonData = data;

        // 1. Показване на форматирания JSON обект на подходящо място в интерфейса
        $("#jsonOutput").html(syntaxHighlightJson(data));
        $("#copyJsonBtn, #downloadJsonBtn").prop("disabled", false);

        // 2. Попълване на обобщените карти и таблицата
        $("#dishTitle").text(data.dish_name || "Анализирани хранителни продукти");
        $("#metaModeBadge")
            .text((data.model_used || "gemini") + " · " + (data.execution_mode || "sync"))
            .removeClass("d-none");

        const totals = data.totals || {};
        $("#totalGrams, #footGrams").text(Number(totals.estimated_grams || 0).toFixed(1));
        $("#totalProteins, #footProteins").text(Number(totals.proteins_g || 0).toFixed(1));
        $("#totalFats, #footFats").text(Number(totals.fats_g || 0).toFixed(1));
        $("#totalCarbs, #footCarbs").text(Number(totals.carbs_g || 0).toFixed(1));
        $("#totalKcal").text(Number(totals.estimated_kcal || 0).toFixed(0));

        // Задача 3: калории по Атуотър (4 kcal/g белтъци, 9 kcal/g мазнини, 4 kcal/g въглехидрати)
        const proteinKcal = 4 * Number(totals.proteins_g || 0);
        const fatKcal = 9 * Number(totals.fats_g || 0);
        const carbKcal = 4 * Number(totals.carbs_g || 0);
        const totalMacroKcal = proteinKcal + fatKcal + carbKcal;
        setKcalShare("#proteinKcalBar", proteinKcal, totalMacroKcal);
        setKcalShare("#fatKcalBar", fatKcal, totalMacroKcal);
        setKcalShare("#carbKcalBar", carbKcal, totalMacroKcal);

        const $tbody = $("#ingredientsTableBody").empty();
        const ingredients = Array.isArray(data.ingredients) ? data.ingredients : [];

        if (ingredients.length === 0) {
            $tbody.append(
                '<tr><td colspan="5" class="text-center text-muted py-3">Не са открити хранителни съставки на изображението.</td></tr>'
            );
        } else {
            $.each(ingredients, function (_idx, item) {
                const $row = $("<tr>");
                const $nameCell = $("<td>").addClass("fw-semibold").text(item.name);
                $.each(item.allergens, function (_index, allergenName) {
                    const badgeClass = ALLERGEN_BADGE_CLASSES[allergenName] || DEFAULT_ALLERGEN_BADGE_CLASS;
                    $nameCell.append(" ", $("<span>").addClass("badge " + badgeClass).text(allergenName));
                });
                $row.append($nameCell);
                $row.append($("<td>").addClass("text-end").text(Number(item.estimated_grams).toFixed(1)));
                $row.append($("<td>").addClass("text-end text-primary").text(Number(item.proteins_g).toFixed(1)));
                $row.append($("<td>").addClass("text-end text-warning-emphasis").text(Number(item.fats_g).toFixed(1)));
                $row.append($("<td>").addClass("text-end text-success").text(Number(item.carbs_g).toFixed(1)));
                $tbody.append($row);
            });
        }

        $("#analysisNotes").text(data.notes || "");
        $("#emptySummaryState").addClass("d-none");
        $("#nutritionSummaryContent").removeClass("d-none");
    }

    // Избраната снимка (файл или примерна) във FormData; null и съобщение за грешка, ако няма снимка
    function createImageFormData() {
        const fileInput = $("#imageInput")[0];
        const hasUploadedFile = fileInput.files && fileInput.files.length > 0;

        if (!hasUploadedFile && !selectedSampleBlob) {
            showError("Моля, изберете снимка с хранителни продукти или натиснете „Зареди примерна снимка“.");
            return null;
        }

        const formData = new FormData();
        if (hasUploadedFile) {
            formData.append("image", fileInput.files[0]);
        } else {
            formData.append("image", selectedSampleBlob, "sample_meal.png");
        }
        return formData;
    }

    // Задача 2: JSON отговорът в панел 2, а моделите, калориите и времето в панел 4
    function renderComparisonResult(data) {
        latestJsonData = data;
        $("#jsonOutput").html(syntaxHighlightJson(data));
        $("#copyJsonBtn, #downloadJsonBtn").prop("disabled", false);

        const $tbody = $("#comparisonTableBody").empty();
        $.each(data.results, function (_index, result) {
            const $row = $("<tr>");
            $row.append($("<td>").addClass("fw-semibold").text(result.model_used));
            $row.append($("<td>").text(result.dish_name));
            $row.append($("<td>").addClass("text-end").text(Number(result.totals.estimated_kcal).toFixed(1)));
            $tbody.append($row);
        });

        $("#averageKcal").text(Number(data.average_estimated_kcal).toFixed(1));
        $("#executionTime").text(Number(data.execution_time_seconds).toFixed(2));
        $("#comparisonCard").removeClass("d-none");
    }

    // Изпращане на AJAX заявка чрез jQuery
    $("#analyzeForm").on("submit", function (e) {
        e.preventDefault();
        hideError();

        const formData = createImageFormData();
        if (!formData) {
            return;
        }
        formData.append("model", $("#modelSelect").val());

        const mode = $("input[name='executionMode']:checked").val();
        const endpoint = mode === "async" ? "/api/analyze-async" : "/api/analyze";

        $("#submitBtn").prop("disabled", true);
        $("#submitBtnText").addClass("d-none");
        $("#submitSpinner").removeClass("d-none");

        $.ajax({
            url: endpoint,
            type: "POST",
            data: formData,
            processData: false,
            contentType: false,
            dataType: "json",
            success: function (responseJson) {
                renderAnalysisResult(responseJson);
            },
            error: function (jqXHR) {
                let errMsg = "Възникна грешка при анализа на изображението.";
                if (jqXHR.responseJSON && jqXHR.responseJSON.error) {
                    errMsg = jqXHR.responseJSON.error;
                }
                showError(errMsg);
            },
            complete: function () {
                $("#submitBtn").prop("disabled", false);
                $("#submitSpinner").addClass("d-none");
                $("#submitBtnText").removeClass("d-none");
            }
        });
    });

    // Задача 2: паралелно сравнение на двата модела чрез /api/compare-models
    $("#compareModelsBtn").on("click", function () {
        hideError();

        const formData = createImageFormData();
        if (!formData) {
            return;
        }

        $("#compareModelsBtn").prop("disabled", true);
        $("#compareBtnText").addClass("d-none");
        $("#compareSpinner").removeClass("d-none");

        $.ajax({
            url: "/api/compare-models",
            type: "POST",
            data: formData,
            processData: false,
            contentType: false,
            dataType: "json",
            success: function (responseJson) {
                renderComparisonResult(responseJson);
            },
            error: function (jqXHR) {
                let errMsg = "Възникна грешка при сравнението на моделите.";
                if (jqXHR.responseJSON && jqXHR.responseJSON.error) {
                    errMsg = jqXHR.responseJSON.error;
                }
                showError(errMsg);
            },
            complete: function () {
                $("#compareModelsBtn").prop("disabled", false);
                $("#compareSpinner").addClass("d-none");
                $("#compareBtnText").removeClass("d-none");
            }
        });
    });

    // Копиране на JSON в клипборда
    $("#copyJsonBtn").on("click", function () {
        if (!latestJsonData) return;
        const raw = JSON.stringify(latestJsonData, null, 2);
        navigator.clipboard.writeText(raw).then(function () {
            const $btn = $("#copyJsonBtn");
            const originalHtml = $btn.html();
            $btn.html('<i class="bi bi-check2 me-1"></i>Копирано!');
            setTimeout(function () {
                $btn.html(originalHtml);
            }, 1800);
        });
    });

    // Изтегляне на JSON файл
    $("#downloadJsonBtn").on("click", function () {
        if (!latestJsonData) return;
        const blob = new Blob([JSON.stringify(latestJsonData, null, 2)], {
            type: "application/json;charset=utf-8"
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = "nutrition_analysis.json";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    });
});
