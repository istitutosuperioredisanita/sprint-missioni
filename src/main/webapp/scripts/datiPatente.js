'use strict';

/* Dati Patente */

missioniApp.factory('DatiPatenteService', function ($resource) {
        return $resource('api/rest/datiPatente/:id', {}, {
            'delete': { method: 'DELETE' }
        });
    });

missioniApp.factory('DatiPatenteServiceUser', function ($resource) {
    return {
      get: function(user){
        return $resource('api/rest/datiPatente', {}, {
            'get': { method: 'GET', params: {user:user}, isArray: false}
        }).get();
      }
    }
    });

missioniApp.controller('DatiPatenteController', function ($scope, DatiPatenteService, DatiPatenteServiceUser, ProxyService, $sessionStorage, DateService, ui) {

    $scope.userSpecialBuild = function(accountLog, uoForUsersSpecial){
        var lista = DateService.today().then(function(result){
            if (result){
                var anno = result.getFullYear();
                var elenco = ProxyService.getUos(anno, null, ProxyService.buildUoRichiedenteSiglaFromUoSiper(accountLog));
                var res = elenco.then(function(result){
                    $scope.uoForUsersSpecial = [];
                    if (result && result.data){
                        var uos = result.data.elements;
                        var ind = -1;
                        for (var i=0; i<uos.length; i++) {
                           for (var k=0; k<uoForUsersSpecial.length; k++) {
                              if (uos[i].cd_unita_organizzativa == ProxyService.buildUoSiglaFromUoSiper(uoForUsersSpecial[k].codice_uo)){
                                  ind ++;
                                  $scope.uoForUsersSpecial[ind] = uos[i];
                               }
                            }
                        }
                        if ($scope.uoForUsersSpecial.length === 1){
                            $scope.uoWorkForSpecialUser = $scope.uoForUsersSpecial[0];
                            $scope.reloadUoWork($scope.uoWorkForSpecialUser.cd_unita_organizzativa);
                        }
                        return uos;
                    } else {
                        $scope.accountModel = accountLog;
                        return uos;
                    }
                });
                return res;
            }
        });
        return lista;
    }

        var accountLog = $sessionStorage.account;
        var uoForUsersSpecial = accountLog.uoForUsersSpecial;
        if (uoForUsersSpecial){
            $scope.userSpecial = true;
            var res = $scope.userSpecialBuild(accountLog, uoForUsersSpecial);
            var a = res.then(function(result){
              var dat = result;
              if ($scope.accountModel){
                $scope.datiPatenteModel = DatiPatenteServiceUser.get($scope.accountModel.login);
              }
            });
        } else {
            $scope.accountModel = accountLog;
            $scope.datiPatenteModel = DatiPatenteServiceUser.get($scope.accountModel.login);
        }

        $scope.success = null;
        $scope.error = null;

        // nessun messaggio di validazione finché l'utente non ha compilato o lasciato un campo
        $scope.visited = {};
        var resetValidazione = function () {
            $scope.visited = {};
            if ($scope.form) {
                $scope.form.$setPristine();
            }
        };

        $scope.save = function () {
            if ($scope.saving) {
                return;
            }
            // campi obbligatori: se manca qualcosa si mostrano i messaggi in rosso e non si salva
            if (!$scope.datiPatenteModel || !$scope.datiPatenteModel.numero || !$scope.datiPatenteModel.dataRilascio
                    || !$scope.datiPatenteModel.dataScadenza || !$scope.datiPatenteModel.ente) {
                $scope.visited = {numero: true, dataRilascio: true, dataScadenza: true, ente: true};
                return;
            }
            $scope.success = null;
            $scope.error = null;
            $scope.errorMessage = null;
            $scope.saving = true;
            // data locale senza fuso orario, altrimenti il server la salva un giorno prima
            var soloData = function (data) {
                return data ? moment(data).format('YYYY-MM-DD') + 'T00:00:00' : data;
            };
            var dati = angular.extend({}, $scope.datiPatenteModel, {
                uid: $scope.accountModel.login,
                dataRilascio: soloData($scope.datiPatenteModel.dataRilascio),
                dataScadenza: soloData($scope.datiPatenteModel.dataScadenza)
            });
            DatiPatenteService.save(dati,
                function (value, responseHeaders) {
                    $scope.saving = false;
                    ui.ok_message("Dati patente salvati.");
                    DatiPatenteServiceUser.get($scope.accountModel.login).$promise.then(function (patente) {
                        $scope.datiPatenteModel.id = patente.id;
                    });
                },
                function (httpResponse) {
                    $scope.saving = false;
                    // gli errori di validazione del server sono già mostrati in popup dall'interceptor
                    if (!(httpResponse.data && httpResponse.data.isFromApplication)) {
                        ui.error("Errore: i dati della patente non sono stati salvati.");
                    }
                });
        };

        $scope.confirmDelete = function () {
            $scope.success = null;
            $scope.delSuccess = null;
            $scope.error = null;
            ui.confirmCRUD("Confermi l'eliminazione dei dati della patente?", deleteDatiPatente);
        };

        var deleteDatiPatente = function () {
            if (!$scope.datiPatenteModel || !$scope.datiPatenteModel.id) {
                return;
            }
            DatiPatenteService.delete({id: $scope.datiPatenteModel.id},
                function () {
                    $scope.datiPatenteModel = {};
                    resetValidazione();
                    ui.ok_message("Dati patente eliminati.");
                },
                function (httpResponse) {
                    if (!(httpResponse.data && httpResponse.data.isFromApplication)) {
                        ui.error("Errore: i dati della patente non sono stati eliminati.");
                    }
                });
        };

    $scope.reloadUserWork = function(uid){
        $scope.success = null;
        $scope.delSuccess = null;
        $scope.error = null;
        if (uid){
            var person = ProxyService.getPerson(uid).then(function(result){
                if (result){
                    $scope.accountModel = result;
                    var datiPatente = DatiPatenteServiceUser.get($scope.accountModel.login);
                        $scope.datiPatenteModel = datiPatente;
                        resetValidazione();
                }
            });
        }
    }

    $scope.reloadUoWork = function(uo){
        resetValidazione();
        $scope.accountModel = null;
        $scope.elencoPersone = [];
        $scope.success = null;
        $scope.error = null;
        $scope.userWork = null;
        if (uo){
            $scope.disableUo = true;
            var persons = ProxyService.getPersons(uo).then(function(result){
                if (result ){
                    $scope.elencoPersone = result;
                    $scope.disableUo = false;
                }
            });
        }
    }
});
