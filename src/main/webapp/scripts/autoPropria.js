'use strict';

/* Controller */

missioniApp.factory('AutoProprieService', function ($resource) {
    return {
      get: function(user){
        return $resource('api/rest/autoPropria/:ids', {}, {
            'get': { method: 'GET', params: {user:user}, isArray: true}
        }).get();
      }
    }
  });

missioniApp.factory('AutoProprieServiceTarga', function ($resource) {
    return {
      get: function(targa){
        return $resource('api/rest/autoPropria/targa/:targa', {targa: targa}).get();
      }
    }
  });

missioniApp.factory('AutoProprieServiceCud', function ($resource) {
    
        return $resource('api/rest/autoPropria/:ids', {}, {
            'add':  { method: 'POST'},
            'modify':  { method: 'PUT'},
            'delete':  { method: 'DELETE'}
        });
    });

missioniApp.controller('AutoPropriaController', function ($scope, AutoProprieService, AutoProprieServiceTarga, AutoProprieServiceCud, ProxyService, $sessionStorage, ui, DateService, DatiPatenteServiceUser) {
   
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

        $scope.success = null;
        $scope.delSuccess = null;
        $scope.error = null;

        // senza i dati della patente non si possono inserire le auto proprie
        $scope.verificaPatente = function () {
            $scope.patenteInserita = undefined;
            if ($scope.accountModel && $scope.accountModel.login) {
                DatiPatenteServiceUser.get($scope.accountModel.login).$promise.then(function (patente) {
                    $scope.patenteInserita = !!(patente && patente.id);
                    if (!$scope.patenteInserita) {
                        ui.message("Per inserire un'auto propria è prima necessario inserire i dati della patente.");
                    }
                }, function () {
                    $scope.patenteInserita = false;
                });
            }
        };
        var accountLog = $sessionStorage.account;
        var uoForUsersSpecial = accountLog.uoForUsersSpecial;
        if (uoForUsersSpecial){
            $scope.userSpecial = true;
            var res = $scope.userSpecialBuild(accountLog, uoForUsersSpecial);
            var a = res.then(function(result){
              var dat = result;
              if ($scope.accountModel){
                $scope.autoProprie = AutoProprieService.get($scope.accountModel.login);
                $scope.verificaPatente();
              }
            });
        } else {
            $scope.accountModel = accountLog;
            $scope.autoProprie = AutoProprieService.get($scope.accountModel.login);
            $scope.verificaPatente();
        }

    $scope.saveButtonDisable = function (rigaAutoPropria) {
      return rigaAutoPropria===undefined || 
             rigaAutoPropria.marca === undefined ||
             rigaAutoPropria.modello === undefined ||
             rigaAutoPropria.targa === undefined ||
             rigaAutoPropria.polizzaAssicurativa === undefined|| 
             rigaAutoPropria.marca === "" ||
             rigaAutoPropria.modello === "" ||
             rigaAutoPropria.targa === "" ||
             rigaAutoPropria.polizzaAssicurativa === "" ||
             !$scope.targaValida(rigaAutoPropria.targa);
    }

    $scope.confirmDelete = function (index) {
        $scope.success = null;
        $scope.delSuccess = null;
        var autoPropriaEliminata = $scope.autoProprie[index];
        ui.confirmCRUD("Confermi l'eliminazione dell'auto "+autoPropriaEliminata.marca+" - "+autoPropriaEliminata.modello+"?", deleteAutoPropria, index);
//        deleteAutoPropria(index);
    }

    var TARGA_REGEX = /^[A-HJ-NP-TV-Z]{2}[0-9]{3}[A-HJ-NP-TV-Z]{2}$/;

    $scope.targaValida = function(targa) {
        return TARGA_REGEX.test((targa || '').replace(/[\s.\-]/g, '').toUpperCase());
    };

    // se la targa è già registrata (anche da un altro dipendente) marca, modello e polizza vengono
    // precompilati e bloccati: sono quelli dell'auto già registrata e non si possono modificare
    var sbloccaDatiTarga = function (riga) {
      if (riga.datiDaTarga) {
        riga.marca = '';
        riga.modello = '';
        riga.polizzaAssicurativa = '';
        riga.datiDaTarga = false;
        riga.targaSegnalata = null;
      }
    };

    $scope.cercaDatiTarga = function (riga) {
      if (!riga) {
        return;
      }
      if (!$scope.targaValida(riga.targa)) {
        sbloccaDatiTarga(riga);
        return;
      }
      var targa = riga.targa.replace(/[\s.\-]/g, '').toUpperCase();
      AutoProprieServiceTarga.get(targa).$promise.then(function (dati) {
        if (riga.targa.replace(/[\s.\-]/g, '').toUpperCase() !== targa) {
          return; // nel frattempo la targa è cambiata
        }
        if (dati.marca) {
          riga.marca = dati.marca;
          riga.modello = dati.modello;
          riga.polizzaAssicurativa = dati.polizzaAssicurativa;
          riga.datiDaTarga = true;
          if (riga.targaSegnalata !== targa) {
            riga.targaSegnalata = targa;
            ui.message("La targa " + targa + " appartiene già a un'auto esistente: marca, modello e polizza assicurativa sono stati sostituiti con i dati dell'auto registrata e non sono modificabili.");
          }
        } else {
          sbloccaDatiTarga(riga);
        }
      });
    };

    $scope.edit= function (autoPropria) {
      autoPropria.editing = true;
      $scope.success = null;
      $scope.delSuccess = null;
    }

    var undoEditing = function (autoPropria) {
      delete autoPropria.editing;
      annullaMessaggiErrore();
    }

    $scope.undo = function (autoPropria) {
      undoEditing(autoPropria);
    }

    var annullaMessaggiErrore = function () {
      delete $scope.errorTargaExists;
      delete $scope.error;
      delete $scope.errorMessage;
    }

    $scope.addAutoPropria = function () {
      $scope.addRigaAutoPropria = true;
      $scope.newAutoPropria = {uid: $scope.accountModel.login};
      $scope.success = null;
      $scope.delSuccess = null;
      annullaMessaggiErrore();
    }

    var annullaDatiNuovaRiga = function () {
      delete $scope.addRigaAutoPropria;
      delete $scope.newAutoPropria;
      annullaMessaggiErrore();
    }

    $scope.undoAddAutoPropria = function () {
        annullaDatiNuovaRiga();
    }

    $scope.insertAutoPropria = function (newRigaAutoPropria) {
      newRigaAutoPropria.uid = $scope.accountModel.login;
            AutoProprieServiceCud.add(newRigaAutoPropria,
                    function (value, responseHeaders) {
                        $scope.autoProprie.push(value);
                        ui.ok_message("Auto propria salvata.");
                        annullaDatiNuovaRiga();
                    },
                    function (httpResponse) {
                        // gli errori di validazione del server sono già mostrati in popup dall'interceptor
                        if (!(httpResponse.data && httpResponse.data.isFromApplication)) {
                            ui.error("Errore: le informazioni dell'auto propria non sono state salvate.");
                        }
                    }
            );
    }

    $scope.modifyAutoPropria = function (autoPropriaModificata) {
            AutoProprieServiceCud.modify(autoPropriaModificata,
                    function (value, responseHeaders) {
                        ui.ok_message("Auto propria salvata.");
                        undoEditing(autoPropriaModificata);
                    },
                    function (httpResponse) {
                        // gli errori di validazione del server sono già mostrati in popup dall'interceptor
                        if (!(httpResponse.data && httpResponse.data.isFromApplication)) {
                            ui.error("Errore: le informazioni dell'auto propria non sono state salvate.");
                        }
                    }
            );
    }

    var deleteAutoPropria = function (index) {
            AutoProprieServiceCud.delete({ids:$scope.autoProprie[index].id},
                    function (responseHeaders) {
                        $scope.autoProprie.splice(index,1);
                        ui.ok_message("Auto propria eliminata.");
//                        annullaDatiNuovaRiga();
                    },
                    function (httpResponse) {
                        if (!(httpResponse.data && httpResponse.data.isFromApplication)) {
                            ui.error("Errore: l'auto propria non è stata eliminata.");
                        }
                    }
            );
    }

    $scope.reloadUserWork = function(uid){
        if (uid){
            var person = ProxyService.getPerson(uid).then(function(result){
                if (result){
                    $scope.restRimborsiMissioneDaAnnullare(result);
                    $scope.accountModel = result;
                    $sessionStorage.accountWork = result;
                }
            });
        }
    }

    $scope.reloadUserWork = function(uid){
        $scope.success = null;
        $scope.delSuccess = null;
        $scope.error = null;
        if (uid){
            var person = ProxyService.getPerson(uid).then(function(result){
                if (result){
                    $scope.accountModel = result;
                    $scope.autoProprie = AutoProprieService.get($scope.accountModel.login);
                    $scope.verificaPatente();
                }
            });
        }
    }

    $scope.reloadUoWork = function(uo){
        $scope.accountModel = null;
        $scope.elencoPersone = [];
        $scope.success = null;
        $scope.delSuccess = null;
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
