'use strict';

angular.module('missioniApp')
  .directive('cnrWidgetDate', function () {
    // Restituisce una data valida oppure null: una data non valida mostrerebbe NaN/NaN/NaN nel campo
    function toDate (value){
      if (!value){
        return null;
      }
      if (value instanceof Date){
        return Number.isNaN(value.getTime()) ? null : value;
      }
      var data = /^\d{2}\/\d{2}\/\d{4}$/.test(value) ? moment(value, 'DD/MM/YYYY') : moment(value);
      return data.isValid() ? data.toDate() : null;
    }

    // Aggiorna il campo dal modello: clearDate va ignorato perche' il digest e' gia' in corso
    function aggiornaCampo (scope, data, valore){
      scope.aggiornamentoDaModello = true;
      data.datepicker('update', valore);
      scope.aggiornamentoDaModello = false;
    }

    function setDatetime (scope, element){
              var data = element.find('input');
              var dataInizio = null;
              var dataFine = null;
              if (scope.startDate){
                dataInizio = new Date(scope.startDate);
              }
              if (scope.endDate){
                dataFine = new Date(scope.endDate);
              }
              data.datepicker({
                language: "it",
                autoclose: true,
                todayBtn: "linked",
                todayHighlight: true,
                endDate: dataFine,
                startDate: dataInizio,
                format: "dd/mm/yyyy",
                weekStart: 1
              }).on('changeDate', function (event) {
                var newDate = event.date;
                scope.ngModelDate = newDate;
                scope.$apply();
                scope.$emit('cambioData', newDate);
              }).on('clearDate', function () {
                if (scope.aggiornamentoDaModello){
                  return;
                }
                // data cancellata dal campo: il datepicker non genera changeDate, quindi azzero il modello
                scope.ngModelDate = null;
                scope.$apply();
              }).on('show', function (event) {
                var newDate = event.date;
                scope.ngModelDate = newDate;
                scope.$apply();
              });
              data.datepicker("update",scope.ngModelDate);
    }

    return {
      restrict: 'AE',
      scope: {
        ngModelDate: '=',
        dateName: '=',
        disabilitato: '=',
        labelDate: '=',
        endDate: '=',
        startDate: '='
      },
      templateUrl: 'views/datepicker.html',
      link: function link(scope, element, attrs) {
          scope.label = attrs.label;
          var init = true;
          scope.$watch('ngModelDate', function (startValue) {
            var nuovaData = toDate(startValue);
            if (init){
              // il datepicker e i suoi eventi vanno agganciati una volta sola
              init = false;
              if (startValue){
                scope.ngModelDate = nuovaData;
              }
              setDatetime(scope, element);
              return;
            }
            var data = element.find('input');
            if (nuovaData){
              // valore cambiato dopo il primo: aggiorna il campo
              var corrente = data.datepicker('getDate');
              if (!corrente || corrente.getTime() !== nuovaData.getTime()) {
                aggiornaCampo(scope, data, nuovaData);
              }
              if (nuovaData !== startValue) {
                scope.ngModelDate = nuovaData;
              }
            } else {
              aggiornaCampo(scope, data, null);
            }
          });
      }
    };
  });
